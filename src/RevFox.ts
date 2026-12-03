import type { EventSubscription } from 'react-native';

import NativeRevFox, { type Spec } from './NativeRevFoxReactNative';
import {
  decodeAppTransaction,
  decodeCustomer,
  decodeOffers,
  decodePackage,
  decodePackages,
  decodeProducts,
  decodePurchaseIntent,
  decodePurchaseResult,
  decodeRefundRequestStatus,
  wireName,
  type Json,
} from './codec';
import { RevFoxError, toRevFoxError } from './errors';
import type {
  RevFoxAppTransaction,
  RevFoxConfiguration,
  RevFoxCustomer,
  RevFoxLogHandler,
  RevFoxLogLevel,
  RevFoxOffer,
  RevFoxPackage,
  RevFoxPackages,
  RevFoxProduct,
  RevFoxPurchaseIntent,
  RevFoxPurchaseOptions,
  RevFoxPurchaseResult,
  RevFoxPurchaseStatus,
  RevFoxRefundRequestStatus,
  RevFoxStoreMessageType,
  RevFoxTrackingAuthorizationStatus,
} from './types';
import { revfoxReactNativeVersion } from './version';

function native(): Spec {
  if (!NativeRevFox) {
    throw new RevFoxError(
      'unsupported_platform',
      'RevFox runs on iOS and Android only. Is @revfox/react-native linked, and the app rebuilt?'
    );
  }
  return NativeRevFox;
}

/** Calls the native module, turning what it rejects with into a `RevFoxError`. */
async function invoke<T>(call: (module: Spec) => Promise<T>): Promise<T> {
  try {
    return await call(native());
  } catch (e) {
    throw toRevFoxError(e);
  }
}

type CustomerListener = (customer: RevFoxCustomer) => void;
type PurchaseIntentListener = (intent: RevFoxPurchaseIntent) => void;

/**
 * One native subscription, shared by every listener. `received` says whether a
 * listener has had a customer yet, so the catch-up in
 * `addCustomerUpdateListener` doesn't repeat one.
 */
const customerListeners = new Map<CustomerListener, { received: boolean }>();
let customerSubscription: EventSubscription | null = null;

const intentListeners = new Set<PurchaseIntentListener>();
let intentSubscription: EventSubscription | null = null;

let logHandler: RevFoxLogHandler | null = null;
let logSubscription: EventSubscription | null = null;

/**
 * The RevFox SDK for React Native. Everything is static:
 *
 * ```ts
 * await RevFox.configure({
 *   apiKey: '...',
 *   baseUrl: 'https://revfox.example.com',
 * });
 * const pkg = await RevFox.getPackage('default');
 * const result = await RevFox.purchase(pkg.products[0]);
 * ```
 *
 * Every call is forwarded to the native RevFox SDK (StoreKit 2 on iOS, Play
 * Billing on Android), so behaviour matches theirs exactly. Failures are
 * thrown as `RevFoxError`.
 */
export abstract class RevFox {
  // region Logging

  /**
   * Minimum level the native SDK logs at. Defaults to `info`; set `debug`
   * while integrating to see every request and response. Set it before
   * `configure` to capture startup.
   */
  static setLogLevel(level: RevFoxLogLevel): Promise<void> {
    return invoke((m) => m.setLogLevel(level.toUpperCase()));
  }

  /**
   * Routes native SDK log output into JavaScript, such as your own logger or
   * crash reporter, instead of Console / Logcat. Pass `null` to restore the
   * default.
   */
  static setLogHandler(handler: RevFoxLogHandler | null): Promise<void> {
    logHandler = handler;
    if (handler && !logSubscription) {
      logSubscription = native().onLog(({ level, message }) => {
        logHandler?.(level.toLowerCase() as RevFoxLogLevel, message);
      });
    } else if (!handler && logSubscription) {
      logSubscription.remove();
      logSubscription = null;
    }
    return invoke((m) => m.setLogHandlerEnabled(handler !== null));
  }

  // endregion

  // region Lifecycle

  /**
   * Configures the SDK. Call once, as early in launch as you can.
   *
   * Calling it again with the same configuration, as a JavaScript reload does,
   * is a no-op. A different configuration throws `already_initialized`; the
   * native SDKs live for the whole process.
   */
  static configure(configuration: RevFoxConfiguration): Promise<void> {
    return invoke((m) =>
      m.initialize({
        apiKey: configuration.apiKey,
        baseUrl: configuration.baseUrl,
        customerId: configuration.customerId ?? null,
        transactionFinisher: (
          configuration.transactionFinisher ?? 'automatic'
        ).toUpperCase(),
        allowInsecure: configuration.allowInsecure ?? false,
        environment: configuration.environment?.toUpperCase() ?? null,
        consumableProductIds: [...(configuration.consumableProductIds ?? [])],
        showStoreMessagesAutomatically:
          configuration.showStoreMessagesAutomatically ?? true,
        // Customers report this package's version, not the native SDK's alone.
        sdkVersion: revfoxReactNativeVersion,
      })
    );
  }

  /** Whether `configure` has been called. */
  static isConfigured(): Promise<boolean> {
    return invoke((m) => m.isInitialized());
  }

  /**
   * The ID of the customer RevFox is running as: yours after `logIn`, or the
   * anonymous one it generated.
   */
  static getCustomerId(): Promise<string | null> {
    return invoke((m) => m.currentCustomerId());
  }

  /** The latest customer snapshot, or `null` before the first one is known. */
  static async getCustomer(): Promise<RevFoxCustomer | null> {
    const map = await invoke((m) => m.currentCustomer());
    return map ? decodeCustomer(map as Json) : null;
  }

  /**
   * Calls `listener` with the customer now, when there is a cached snapshot,
   * and every time it changes, until the returned function or
   * `removeCustomerUpdateListener` removes it. A paywall can render before the
   * network answers. Add as many listeners as you like.
   *
   * ```ts
   * useEffect(
   *   () => RevFox.addCustomerUpdateListener((c) => setPro(c.benefits.includes('pro'))),
   *   []
   * );
   * ```
   */
  static addCustomerUpdateListener(listener: CustomerListener): () => void {
    const remove = () => RevFox.removeCustomerUpdateListener(listener);
    if (customerListeners.has(listener)) return remove;
    const module = native();
    const state = { received: false };
    customerListeners.set(listener, state);
    if (!customerSubscription) {
      customerSubscription = module.onCustomerUpdate((json) => {
        const customer = decodeCustomer(json as Json);
        for (const [each, eachState] of [...customerListeners]) {
          eachState.received = true;
          each(customer);
        }
      });
      module.startCustomerUpdates();
    }
    // The native side starts with the current customer for the first
    // listener only; later ones are caught up here.
    RevFox.getCustomer()
      .then((current) => {
        if (
          current &&
          !state.received &&
          customerListeners.get(listener) === state
        ) {
          state.received = true;
          listener(current);
        }
      })
      .catch(() => {});
    return remove;
  }

  /** Stops calling a listener added with `addCustomerUpdateListener`. */
  static removeCustomerUpdateListener(listener: CustomerListener): void {
    if (!customerListeners.delete(listener)) return;
    if (customerListeners.size === 0 && customerSubscription) {
      customerSubscription.remove();
      customerSubscription = null;
      native().stopCustomerUpdates();
    }
  }

  // endregion

  // region Identity

  /**
   * Tells RevFox which of your customers is using the app.
   *
   * Call this when someone signs in. Anything bought while the app ran
   * anonymously is carried over to the customer you name here. If this
   * throws, RevFox is still running as whoever it was before; calling it again
   * later carries the same purchases over.
   */
  static async logIn(customerId: string): Promise<RevFoxCustomer> {
    return decodeCustomer(
      (await invoke((m) => m.setCustomer(customerId))) as Json
    );
  }

  /**
   * Signs the current customer out, leaving RevFox running anonymously again.
   * Entitlements stop being reported immediately.
   *
   * Throws `already_anonymous` if nobody is signed in.
   */
  static logOut(): Promise<void> {
    return invoke((m) => m.clearCustomer());
  }

  // endregion

  // region Attributes
  //
  // Attributes describe a customer on the dashboard. App version and locale
  // are reported automatically; everything personal comes from these setters.
  // Values are saved straight away and sent with the next sync, and can be set
  // before `configure`. Passing `null` clears a value.

  /**
   * Sets custom attributes. Keys starting with `$` are reserved for RevFox and
   * are ignored; use the dedicated setters for those.
   */
  static setAttributes(
    attributes: Record<string, string | null>
  ): Promise<void> {
    return invoke((m) => m.setAttributes({ ...attributes }));
  }

  private static set(field: string, value: string | null): Promise<void> {
    return invoke((m) => m.setAttribute(field, value));
  }

  /** The customer's email address. */
  static setEmail(email: string | null): Promise<void> {
    return RevFox.set('email', email);
  }

  /** The name shown as the customer's profile title. */
  static setDisplayName(displayName: string | null): Promise<void> {
    return RevFox.set('displayName', displayName);
  }

  /** In E.164 format, such as `+905551234567`. */
  static setPhoneNumber(phoneNumber: string | null): Promise<void> {
    return RevFox.set('phoneNumber', phoneNumber);
  }

  /**
   * The push token for this install.
   *
   * On iOS, the APNs device token as a hex string, such as what
   * `messaging().getAPNSToken()` returns. On Android, the Firebase Cloud
   * Messaging registration token.
   */
  static setPushToken(token: string | null): Promise<void> {
    return RevFox.set('pushToken', token);
  }

  /**
   * The IDFA on iOS, only once App Tracking Transparency is authorized, or the
   * Google advertising id on Android.
   */
  static setAdvertisingIdentifier(identifier: string | null): Promise<void> {
    return RevFox.set('advertisingIdentifier', identifier);
  }

  /** **iOS only**; ignored on Android. */
  static setTrackingAuthorizationStatus(
    status: RevFoxTrackingAuthorizationStatus
  ): Promise<void> {
    return RevFox.set('trackingAuthorizationStatus', status);
  }

  /** The attribution network or channel, for example from AppsFlyer or Adjust. */
  static setMediaSource(mediaSource: string | null): Promise<void> {
    return RevFox.set('mediaSource', mediaSource);
  }

  /** The attribution campaign. */
  static setCampaign(campaign: string | null): Promise<void> {
    return RevFox.set('campaign', campaign);
  }

  /** The attribution ad group or ad set. */
  static setAdGroup(adGroup: string | null): Promise<void> {
    return RevFox.set('adGroup', adGroup);
  }

  /** The attribution ad. */
  static setAd(ad: string | null): Promise<void> {
    return RevFox.set('ad', ad);
  }

  /** The attribution keyword. */
  static setKeyword(keyword: string | null): Promise<void> {
    return RevFox.set('keyword', keyword);
  }

  /** The attribution creative. */
  static setCreative(creative: string | null): Promise<void> {
    return RevFox.set('creative', creative);
  }

  // The customer's or install's ID in other tools, so their integrations can
  // send purchase events to the right person. IDs of the install in
  // attribution tools (Adjust, AppsFlyer, Firebase, ...) are kept on sign-out
  // and also collect the device identifiers, unless
  // setAutomaticDeviceIdentifierCollectionEnabled(false); IDs of the user in
  // analytics and messaging tools belong to the customer.

  /** The Adjust device ID (`Adjust.getAdid`). */
  static setAdjustID(adjustID: string | null): Promise<void> {
    return RevFox.set('adjustID', adjustID);
  }

  /** The AppsFlyer ID (`appsFlyer.getAppsFlyerUID`). */
  static setAppsflyerID(appsflyerID: string | null): Promise<void> {
    return RevFox.set('appsflyerID', appsflyerID);
  }

  /** The Appstack ID. */
  static setAppstackID(appstackID: string | null): Promise<void> {
    return RevFox.set('appstackID', appstackID);
  }

  /** The Facebook SDK's anonymous ID (`AppEventsLogger.getAnonymousID`). */
  static setFBAnonymousID(fbAnonymousID: string | null): Promise<void> {
    return RevFox.set('fbAnonymousID', fbAnonymousID);
  }

  /** The Firebase Analytics app instance ID. */
  static setFirebaseAppInstanceID(
    firebaseAppInstanceID: string | null
  ): Promise<void> {
    return RevFox.set('firebaseAppInstanceID', firebaseAppInstanceID);
  }

  /** The Kochava device ID. */
  static setKochavaDeviceID(kochavaDeviceID: string | null): Promise<void> {
    return RevFox.set('kochavaDeviceID', kochavaDeviceID);
  }

  /** The Singular device ID. */
  static setSingularDeviceID(singularDeviceID: string | null): Promise<void> {
    return RevFox.set('singularDeviceID', singularDeviceID);
  }

  /** The Tenjin analytics installation ID. */
  static setTenjinAnalyticsInstallationID(
    tenjinAnalyticsInstallationID: string | null
  ): Promise<void> {
    return RevFox.set(
      'tenjinAnalyticsInstallationID',
      tenjinAnalyticsInstallationID
    );
  }

  /** The Airship channel ID. */
  static setAirshipChannelID(airshipChannelID: string | null): Promise<void> {
    return RevFox.set('airshipChannelID', airshipChannelID);
  }

  /** The Amplitude device ID. */
  static setAmplitudeDeviceID(amplitudeDeviceID: string | null): Promise<void> {
    return RevFox.set('amplitudeDeviceID', amplitudeDeviceID);
  }

  /** The Amplitude user ID. */
  static setAmplitudeUserID(amplitudeUserID: string | null): Promise<void> {
    return RevFox.set('amplitudeUserID', amplitudeUserID);
  }

  /** The Mixpanel distinct ID. */
  static setMixpanelDistinctID(
    mixpanelDistinctID: string | null
  ): Promise<void> {
    return RevFox.set('mixpanelDistinctID', mixpanelDistinctID);
  }

  /** The mParticle ID (MPID). */
  static setMparticleID(mparticleID: string | null): Promise<void> {
    return RevFox.set('mparticleID', mparticleID);
  }

  /** The OneSignal ID. */
  static setOnesignalID(onesignalID: string | null): Promise<void> {
    return RevFox.set('onesignalID', onesignalID);
  }

  /** The OneSignal external user ID. */
  static setOnesignalUserID(onesignalUserID: string | null): Promise<void> {
    return RevFox.set('onesignalUserID', onesignalUserID);
  }

  /** The CleverTap ID. */
  static setCleverTapID(cleverTapID: string | null): Promise<void> {
    return RevFox.set('cleverTapID', cleverTapID);
  }

  /** The PostHog distinct ID. */
  static setPostHogUserID(postHogUserID: string | null): Promise<void> {
    return RevFox.set('postHogUserID', postHogUserID);
  }

  /** The Customer.io ID. */
  static setCustomerioID(customerioID: string | null): Promise<void> {
    return RevFox.set('customerioID', customerioID);
  }

  /** The Iterable user ID. */
  static setIterableUserID(iterableUserID: string | null): Promise<void> {
    return RevFox.set('iterableUserID', iterableUserID);
  }

  /** The Iterable campaign that led to the purchase. */
  static setIterableCampaignID(
    iterableCampaignID: string | null
  ): Promise<void> {
    return RevFox.set('iterableCampaignID', iterableCampaignID);
  }

  /** The Iterable template that led to the purchase. */
  static setIterableTemplateID(
    iterableTemplateID: string | null
  ): Promise<void> {
    return RevFox.set('iterableTemplateID', iterableTemplateID);
  }

  /** The Braze user alias name; set with `setBrazeAliasLabel`. */
  static setBrazeAliasName(brazeAliasName: string | null): Promise<void> {
    return RevFox.set('brazeAliasName', brazeAliasName);
  }

  /** The Braze user alias label; set with `setBrazeAliasName`. */
  static setBrazeAliasLabel(brazeAliasLabel: string | null): Promise<void> {
    return RevFox.set('brazeAliasLabel', brazeAliasLabel);
  }

  /**
   * Sends the device's identifiers, for matching the customer in attribution
   * and ad tools: the IP address and device model and OS version, plus on iOS
   * the IDFV, and the IDFA with the tracking answer when the app links
   * AdSupport and the user allowed tracking; on Android the Google advertising
   * ID, when the app includes
   * `com.google.android.gms:play-services-ads-identifier` and the user has not
   * opted out. Off unless called.
   */
  static collectDeviceIdentifiers(): Promise<void> {
    return invoke((m) => m.collectDeviceIdentifiers());
  }

  /**
   * Whether setting an install's ID in an attribution tool, such as
   * `setAdjustID` or `setAppsflyerID`, also sends the device's identifiers, as
   * `collectDeviceIdentifiers` does. On by default.
   */
  static setAutomaticDeviceIdentifierCollectionEnabled(
    enabled: boolean
  ): Promise<void> {
    return invoke((m) =>
      m.setAutomaticDeviceIdentifierCollectionEnabled(enabled)
    );
  }

  /**
   * Turns on Apple Search Ads attribution. **iOS only**; ignored on Android.
   *
   * Once per install, RevFox gets an attribution token from Apple's AdServices
   * framework and sends it to the backend, which records the Apple Search Ads
   * campaign, ad group and keyword on the customer. Enable Apple Search Ads
   * under Integrations on the dashboard too. No App Tracking Transparency
   * consent is needed. Call it on launch.
   */
  static enableAdServicesAttributionTokenCollection(): Promise<void> {
    return invoke((m) => m.enableAdServicesAttributionTokenCollection());
  }

  // endregion

  // region Products

  /**
   * Resolves a package configured on the RevFox dashboard into the products
   * the store can sell right now. Prices always come from the store.
   */
  static async getPackage(id: string): Promise<RevFoxPackage> {
    return decodePackage((await invoke((m) => m.fetchPackage(id))) as Json);
  }

  /**
   * Every package configured for this app, and the one marked current on the
   * dashboard. Show `current` on the paywall to change what it offers from the
   * dashboard, without an app update.
   */
  static async getPackages(): Promise<RevFoxPackages> {
    return decodePackages((await invoke((m) => m.fetchPackages())) as Json);
  }

  /**
   * Fetches products from the store. Ids the store does not know about are
   * dropped, so the result can be shorter than `ids`; order follows `ids`.
   *
   * On Android a subscription id may name one base plan,
   * `productId:basePlanId`, or the whole subscription, which returns every
   * base plan it has.
   */
  static async getProducts(ids: string[]): Promise<RevFoxProduct[]> {
    return decodeProducts(await invoke((m) => m.fetchProducts([...ids])));
  }

  // endregion

  // region Purchases

  /**
   * Buys a product and reports it to the backend.
   *
   * The store is the authority on whether a purchase happened: once it
   * approves one, this returns `success` even if the backend could not be
   * reached. A purchase is never reported as failed because of a network
   * problem.
   *
   * Not available with `transactionFinisher: 'manual'`; throws
   * `purchase_unavailable`.
   *
   * @param product From `getProducts` or `getPackage`.
   * @param options Offers, account links and Android plan changes; see
   *   `RevFoxPurchaseOptions`.
   */
  static async purchase(
    product: RevFoxProduct,
    options: RevFoxPurchaseOptions = {}
  ): Promise<RevFoxPurchaseResult> {
    const { offer, promoOffer, replacing } = options;
    const result = await invoke((m) =>
      m.purchase({
        productId: product.id,
        // The native product is looked up by id; the package it was shown in
        // travels with it so the purchase reports it.
        packageId: product.packageId,
        offerId: offer?.id ?? null,
        offerKind: offer ? wireName(offer.kind) : null,
        promoOffer: promoOffer ? { ...promoOffer } : null,
        appAccountToken: options.appAccountToken ?? null,
        obfuscatedAccountId: options.obfuscatedAccountId ?? null,
        isPersonalizedPrice: options.isPersonalizedPrice ?? false,
        replacing: replacing
          ? {
              oldProductId: replacing.oldProductId,
              mode: wireName(replacing.mode),
            }
          : null,
      })
    );
    return decodePurchaseResult(result as Json);
  }

  /**
   * **iOS 18 and later.** The win-back offers this customer can redeem on
   * `product`, best first. Buy one with `purchase(product, { offer })`.
   * Usually empty for someone subscribed now or never subscribed. Always empty
   * on Android, where Play lists win-back offers with the others.
   */
  static async eligibleWinBackOffers(
    product: RevFoxProduct
  ): Promise<RevFoxOffer[]> {
    return decodeOffers(
      await invoke((m) => m.eligibleWinBackOffers(product.id))
    );
  }

  /**
   * Whether this customer can get `product`'s introductory offer (a free
   * trial or an introductory price) right now, asking the store again.
   *
   * A product's `introductoryOffer` is already only set when the customer was
   * eligible as it was fetched; use this to check again later, such as after
   * a purchase. On iOS Apple allows one per subscription group. On Android it
   * is whether Play lists an offer with a free or discounted phase on the base
   * plan. Always `false` for one-time products.
   */
  static isEligibleForIntroOffer(product: RevFoxProduct): Promise<boolean> {
    return invoke((m) => m.isEligibleForIntroOffer(product.id));
  }

  /**
   * **iOS 16.4 and later.** Purchases the customer started on the App Store,
   * from a promoted in-app purchase or an in-app event. Listen from launch and
   * buy each one when the app is ready to:
   *
   * ```ts
   * RevFox.addPurchaseIntentListener(async (intent) => {
   *   await RevFox.purchase(intent.product, { offer: intent.offer });
   * });
   * ```
   *
   * An intent that arrived before anyone listened goes to the first listener.
   * Never called on Android. Returns a function that removes the listener.
   */
  static addPurchaseIntentListener(
    listener: PurchaseIntentListener
  ): () => void {
    const module = native();
    intentListeners.add(listener);
    if (!intentSubscription) {
      intentSubscription = module.onPurchaseIntent((json) => {
        const intent = decodePurchaseIntent(json as Json);
        for (const each of [...intentListeners]) each(intent);
      });
      module.startPurchaseIntents();
    }
    return () => {
      if (!intentListeners.delete(listener)) return;
      if (intentListeners.size === 0 && intentSubscription) {
        intentSubscription.remove();
        intentSubscription = null;
        native().stopPurchaseIntents();
      }
    };
  }

  /**
   * Re-attaches purchases the customer already owns to this install. Wire your
   * "Restore Purchases" button to this.
   *
   * A customer with no purchases means the store reported nothing to restore,
   * which is an answer rather than a failure.
   */
  static async restorePurchases(): Promise<RevFoxCustomer> {
    return decodeCustomer((await invoke((m) => m.restorePurchases())) as Json);
  }

  /**
   * **iOS, observer mode.** Reports a StoreKit transaction your own code
   * obtained, by its transaction id, such as `purchase.transactionId` from
   * `react-native-iap`. RevFox verifies and records it, and never finishes it.
   *
   * Throws `transaction_not_found` when StoreKit has no transaction with that
   * id on this device.
   */
  static async submitAppStoreTransaction(
    transactionId: string
  ): Promise<RevFoxCustomer> {
    return decodeCustomer(
      (await invoke((m) => m.submitAppStoreTransaction(transactionId))) as Json
    );
  }

  /**
   * **Android, observer mode.** Reports a Play purchase your own code
   * obtained, once its state is `PURCHASED`. Pass the purchase's
   * `originalJson` and `signature` (with `react-native-iap`,
   * `dataAndroid` and `signatureAndroid`). RevFox records it, and never
   * acknowledges or consumes it.
   */
  static async submitPlayStorePurchase(purchase: {
    originalJson: string;
    signature: string;
  }): Promise<RevFoxCustomer> {
    return decodeCustomer(
      (await invoke((m) =>
        m.submitPlayStorePurchase(purchase.originalJson, purchase.signature)
      )) as Json
    );
  }

  // endregion

  // region Store UI

  /**
   * Shows the store's messages for the customer, when
   * `showStoreMessagesAutomatically` is `false`.
   *
   * On iOS 16 and later, the StoreKit messages held since launch, oldest
   * first, limited to `types` when given. On Android, Google Play's in-app
   * messages, such as a declined payment the customer can fix there; Play
   * decides whether there is one, and `types` is ignored.
   */
  static showStoreMessages(types?: RevFoxStoreMessageType[]): Promise<void> {
    return invoke((m) =>
      m.showStoreMessages(types ? types.map(wireName) : null)
    );
  }

  /**
   * **iOS.** Shows Apple's sheet for redeeming a subscription offer code. A
   * redeemed code reaches the customer update listeners.
   */
  static presentOfferCodeRedeemSheet(): Promise<void> {
    return invoke((m) => m.presentOfferCodeRedeemSheet());
  }

  /**
   * Shows where the customer manages their subscriptions: Apple's sheet on
   * iOS, Google Play's subscriptions page on Android. Changes reach RevFox
   * through the store; the customer is refreshed when the sheet closes on iOS,
   * and when the app returns to the foreground on Android.
   *
   * `subscriptionGroupId` opens one subscription: a product's
   * `subscriptionGroupId`, on iOS 17 and later or on Android.
   */
  static showManageSubscriptions(
    options: { subscriptionGroupId?: string | null } = {}
  ): Promise<void> {
    return invoke((m) =>
      m.showManageSubscriptions(options.subscriptionGroupId ?? null)
    );
  }

  /**
   * **iOS.** Shows Apple's sheet for asking a refund of an App Store
   * `purchase` from the customer's `purchases`. Apple decides, usually within
   * 48 hours; a granted refund reaches the customer update listeners.
   */
  static async beginRefundRequest(
    purchase: RevFoxPurchaseStatus
  ): Promise<RevFoxRefundRequestStatus> {
    return decodeRefundRequestStatus(
      await invoke((m) => m.beginRefundRequest(purchase.id))
    );
  }

  /**
   * **iOS 16 and later.** When and in which version this Apple ID first got
   * the app. The first read can show an App Store sign-in, so call it only
   * when you need it.
   */
  static async appTransaction(): Promise<RevFoxAppTransaction> {
    return decodeAppTransaction(
      (await invoke((m) => m.appTransaction())) as Json
    );
  }

  // endregion
}
