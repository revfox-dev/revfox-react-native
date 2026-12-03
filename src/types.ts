// The public types of the RevFox React Native SDK. They mirror the native
// SDKs' and the Flutter plugin's, named the same where JavaScript allows.

// region Configuration

/** Whether RevFox finishes store transactions itself, or your code does. */
export type RevFoxTransactionFinisher =
  /**
   * Managed mode. RevFox drives purchases and finishes (iOS), or acknowledges
   * and consumes (Android), every transaction.
   */
  | 'automatic'
  /**
   * Observer mode. Your own purchase code runs the store and reports each
   * result with `submitAppStoreTransaction` / `submitPlayStorePurchase`.
   */
  | 'manual';

/**
 * Which store environment a purchase was made against. Xcode, TestFlight and
 * Play license-tester purchases are all `sandbox`.
 */
export type RevFoxEnvironment = 'production' | 'sandbox';

/** How RevFox talks to your backend. */
export interface RevFoxConfiguration {
  /**
   * The app's API key from the RevFox dashboard. Use the key of the app for
   * the platform you are running on.
   */
  apiKey: string;

  /** Where your RevFox backend runs, such as `https://revfox.your-domain.com`. */
  baseUrl: string;

  /**
   * Your own id for the signed-in customer, when you know it at launch. Leave
   * it out to start anonymously.
   */
  customerId?: string | null;

  /** Defaults to `automatic`. */
  transactionFinisher?: RevFoxTransactionFinisher;

  /** Permits an `http` `baseUrl`. Local development only. */
  allowInsecure?: boolean;

  /**
   * **Android only.** Which entitlements this build reads. Left out, RevFox
   * picks sandbox for debuggable builds and production otherwise. On iOS the
   * environment always comes from how the app was signed.
   */
  environment?: RevFoxEnvironment | null;

  /**
   * **Android only.** One-time products that can be bought again. Google Play
   * does not say which products are consumable, so RevFox consumes exactly
   * these and acknowledges every other purchase. On iOS StoreKit already
   * knows.
   */
  consumableProductIds?: string[];

  /**
   * Whether the store's own messages show without you asking: on iOS, StoreKit
   * messages such as price-increase consent or a billing problem, as soon as
   * the app opens; on Android, Google Play's in-app messages, such as a
   * declined payment, once an activity resumes. Set `false` to show them with
   * `RevFox.showStoreMessages` when the app is ready, for example after
   * onboarding. Defaults to `true`.
   */
  showStoreMessagesAutomatically?: boolean;
}

// endregion

// region Logging

/**
 * How much the SDK logs. Messages below the current level are dropped before
 * they are built.
 *
 * - `verbose`: everything, including high-volume tracing.
 * - `debug`: network requests and responses, state transitions. Use while
 *   integrating.
 * - `info`: notable events that are part of normal operation.
 * - `warn`: recoverable problems worth looking at.
 * - `error`: failures.
 */
export type RevFoxLogLevel = 'verbose' | 'debug' | 'info' | 'warn' | 'error';

/** Receives every native SDK message at or above the current log level. */
export type RevFoxLogHandler = (level: RevFoxLogLevel, message: string) => void;

// endregion

// region Customer

/**
 * The pricing phase of a purchase's latest period.
 *
 * - `normal`: full price, or a one-time purchase.
 * - `trial`: a free trial.
 * - `intro`: an introductory price.
 * - `promotional`: a promotional offer, offer code or win-back offer, or
 *   access granted from the RevFox panel or server API.
 * - `prepaid`: a Google Play prepaid plan.
 */
export type RevFoxPeriodType =
  'normal' | 'trial' | 'intro' | 'promotional' | 'prepaid';

/** `familyShared` is Apple Family Sharing; never reported on Android. */
export type RevFoxOwnershipKind = 'purchased' | 'familyShared';

/** A customer and everything they are entitled to. */
export interface RevFoxCustomer {
  id: string;

  /** `true` until `RevFox.logIn` names who is using the app. */
  isAnonymous: boolean;

  /**
   * The benefits (entitlements) the customer has right now. Branch your
   * paywall on these.
   */
  benefits: string[];

  purchases: RevFoxPurchaseStatus[];
}

/** The state of one purchase as the backend sees it. */
export interface RevFoxPurchaseStatus {
  id: string;
  productId: string;
  store: string;

  /**
   * A sandbox purchase never grants anything in a production build, and the
   * reverse is equally true.
   */
  environment: RevFoxEnvironment;
  benefits: string[];
  isActive: boolean;
  willRenew: boolean;
  inGracePeriod: boolean;
  ownership: RevFoxOwnershipKind;
  purchasedAt: Date;
  renewedAt: Date | null;
  expiresAt: Date | null;
  unsubscribedAt: Date | null;
  billingIssueDetectedAt: Date | null;

  /**
   * When the grace period of a failed renewal ends, while `inGracePeriod` is
   * true. The customer keeps access until then.
   */
  gracePeriodExpiresAt: Date | null;

  /**
   * The pricing phase of the latest period: a free trial, an introductory
   * price, a promotional offer, a prepaid plan, or full price.
   */
  periodType: RevFoxPeriodType;

  /**
   * The store page where the customer manages the subscription, or `null` for
   * a one-time purchase or access granted from the RevFox panel. A
   * subscription bought on the other platform links to that platform's store.
   */
  managementUrl: string | null;

  /**
   * The product a subscription that will renew changes to at the end of its
   * period, or `null` without a scheduled change: an App Store downgrade, or a
   * Google Play deferred plan change (`productId:basePlanId`). Once the change
   * takes effect, `productId` is the new product.
   */
  pendingProductId: string | null;
}

/**
 * The App Tracking Transparency answer, as reported by
 * `ATTrackingManager.trackingAuthorizationStatus`.
 */
export type RevFoxTrackingAuthorizationStatus =
  'authorized' | 'denied' | 'restricted' | 'notDetermined';

// endregion

// region Products

export type RevFoxProductKind =
  | 'consumable'
  | 'nonConsumable'
  | 'autoRenewableSubscription'
  | 'nonRenewableSubscription';

/** `winBack` offers are iOS 18 and later, for customers whose subscription lapsed. */
export type RevFoxOfferKind = 'introductory' | 'promotional' | 'winBack';

export type RevFoxOfferPaymentMode = 'payAsYouGo' | 'payUpFront' | 'freeTrial';

export type RevFoxPeriodUnit = 'day' | 'week' | 'month' | 'year';

export interface RevFoxSubscriptionPeriod {
  unit: RevFoxPeriodUnit;
  value: number;
}

/**
 * Something the store can sell right now, with prices as the store reports
 * them.
 *
 * On Android a Play subscription is sold through its base plans, so each base
 * plan is its own product with an id of the form `productId:basePlanId`.
 * One-time products keep their plain id.
 */
export interface RevFoxProduct {
  id: string;
  kind: RevFoxProductKind;
  title: string;
  description: string;

  /**
   * The price as a number, for arithmetic such as per-month comparisons. Show
   * `displayPrice` to people.
   */
  price: number;

  /** The price formatted by the store for the customer's storefront. */
  displayPrice: string;
  currencyCode: string | null;
  currencySymbol: string | null;
  subscriptionPeriod: RevFoxSubscriptionPeriod | null;

  /**
   * The App Store subscription group, or on Android the Play subscription the
   * base plan belongs to.
   */
  subscriptionGroupId: string | null;
  isFamilyShareable: boolean;

  /**
   * The offer `purchase` applies when you do not name one, or `null` when the
   * customer is not eligible for any.
   *
   * On iOS, the App Store introductory offer, present only while the customer
   * is eligible. On Android, the eligible Play offer with the longest free
   * trial, then the one that costs least before the base price.
   */
  introductoryOffer: RevFoxOffer | null;

  /**
   * On iOS, the App Store promotional offers; pass one to `purchase` and the
   * RevFox backend signs it. On Android, the other eligible Play offers.
   */
  promotionalOffers: RevFoxOffer[];

  /**
   * **iOS 18 and later.** Every win-back offer configured for the product,
   * eligible or not. Ask `RevFox.eligibleWinBackOffers` which ones the
   * customer can redeem. Always empty on Android.
   */
  winBackOffers: RevFoxOffer[];

  /**
   * Whether a purchase applies an introductory offer, as of when the product
   * was fetched. The stores already leave out offers the customer can't take,
   * so this is `introductoryOffer !== null`. `RevFox.isEligibleForIntroOffer`
   * asks the store again.
   */
  isEligibleForIntroOffer: boolean;

  /**
   * The RevFox package this product was fetched through with
   * `RevFox.getPackage`, or `null` for a product fetched on its own. Buying
   * the product reports it as the package the customer was shown.
   */
  packageId: string | null;
}

/**
 * A discounted start to a subscription. The top-level price fields describe
 * its first phase; `phases` has all of them.
 */
export interface RevFoxOffer {
  /** The App Store offer id, or the Play offer id. */
  id: string | null;
  kind: RevFoxOfferKind;
  paymentMode: RevFoxOfferPaymentMode;
  price: number;
  displayPrice: string;
  period: RevFoxSubscriptionPeriod;
  periodCount: number;

  /** **Android.** The offer's tags from Play Console. Always empty on iOS. */
  tags: string[];

  /**
   * Every discounted phase, in order, before the base price applies. One on
   * iOS; up to two on Android, such as a free week and then three months at
   * half price.
   */
  phases: RevFoxOfferPhase[];
}

/** One discounted phase of a `RevFoxOffer`. */
export interface RevFoxOfferPhase {
  paymentMode: RevFoxOfferPaymentMode;
  price: number;
  displayPrice: string;
  period: RevFoxSubscriptionPeriod;

  /** How many `period`s the phase lasts. */
  periodCount: number;
}

/**
 * The role a product has in its package, set on the RevFox dashboard. A
 * package has at most one product of each type except `custom`, which is
 * anything else, such as a consumable, found by its identifier.
 */
export type RevFoxPackageProductType =
  | 'monthly'
  | 'annual'
  | 'sixMonth'
  | 'threeMonth'
  | 'twoMonth'
  | 'weekly'
  | 'lifetime'
  | 'custom';

/**
 * One of a package's products as configured on the RevFox dashboard: what it
 * is called and which store products it sells in this app. The products
 * themselves, with prices, are in `RevFoxPackage.products`.
 */
export interface RevFoxPackageProduct {
  /**
   * How the package names the product: the type's name in lower case for the
   * standard types (`monthly`, `annual`, `six_month`, …), or the identifier
   * set on the dashboard for a custom product.
   */
  identifier: string;
  type: RevFoxPackageProductType;
  displayName: string | null;

  /**
   * The store product ids linked to the product. On Android, a subscription
   * base plan is `productId:basePlanId`.
   */
  storeIds: string[];
}

/**
 * A package configured on the RevFox dashboard, resolved into the products the
 * store can sell right now.
 */
export interface RevFoxPackage {
  id: string;
  displayName: string | null;

  /**
   * The store products the package sells, as the store returned them. On
   * Android, each subscription base plan is one product.
   */
  products: RevFoxProduct[];

  /** Text set on the package on the dashboard, such as a paywall's title. */
  metadata: Record<string, string>;

  /**
   * The package's products as configured on the dashboard, with their types.
   * Look products up with `productOfType`, `productWithIdentifier` or
   * shorthands such as `monthly`.
   */
  packageProducts: RevFoxPackageProduct[];

  /**
   * The store product of the package's product of this type, or `null` when it
   * has none or the store did not return it.
   */
  productOfType(type: RevFoxPackageProductType): RevFoxProduct | null;

  /**
   * As `productOfType`, by identifier: `monthly`, or a custom product's
   * identifier.
   */
  productWithIdentifier(identifier: string): RevFoxProduct | null;

  readonly monthly: RevFoxProduct | null;
  readonly annual: RevFoxProduct | null;
  readonly sixMonth: RevFoxProduct | null;
  readonly threeMonth: RevFoxProduct | null;
  readonly twoMonth: RevFoxProduct | null;
  readonly weekly: RevFoxProduct | null;
  readonly lifetime: RevFoxProduct | null;
}

/**
 * Every package configured for the app, and the one marked current on the
 * RevFox dashboard. Returned by `RevFox.getPackages`.
 */
export interface RevFoxPackages {
  /**
   * The package marked current, or `null` when there is none or it sells
   * nothing the store returned.
   */
  current: RevFoxPackage | null;

  /** Every package by identifier, the current one included. */
  all: Record<string, RevFoxPackage>;
}

/** **iOS only.** An App Store promotional offer, signed by your server. */
export interface RevFoxPromoOffer {
  id: string;
  keyId: string;

  /** A lowercase or uppercase UUID string. */
  nonce: string;

  /** The signature, base64-encoded. */
  signature: string;

  /** Milliseconds since the epoch, as signed. */
  timestamp: number;
}

// endregion

// region Purchases

/**
 * A transaction as the backend recorded it, or as the device saw it when the
 * backend could not be reached.
 */
export interface RevFoxTransaction {
  id: string;
  originalTransactionId: string;
  customerId: string;
  ownerId: string;
  accountId: string | null;
  environment: string;
  store: string;
  productId: string;
  productDisplayName: string | null;
  country: string | null;
  purchasedAt: Date;
  expiresAt: Date | null;
  price: number | null;
  priceInPurchasedCurrency: number | null;
  amountPaid: number | null;
  currency: string | null;
  type: string;
  renewalNumber: number | null;
  commissionPercentage: number | null;
  taxPercentage: number | null;
  benefits: string[];

  /** **iOS only.** The signed StoreKit transaction. */
  jws: string | null;

  /** **Android only.** The Play purchase token the backend verified. */
  purchaseToken: string | null;
}

/**
 * When a plan change takes effect and how it is charged. Google Play decides
 * which modes each change allows; switching to a prepaid plan allows only
 * `chargeFullPrice`. A mode it refuses throws `invalid_purchase`.
 *
 * - `withTimeProration`: now. The unused time is credited towards the new plan.
 * - `chargeProratedPrice`: now, charging the price difference for the rest of
 *   the period.
 * - `chargeFullPrice`: now, charging the new plan's full price.
 * - `withoutProration`: now. The new price applies from the next renewal.
 * - `deferred`: at the next renewal. The purchase succeeds now, but the
 *   customer keeps the old plan's benefits until then.
 */
export type RevFoxReplacementMode =
  | 'withTimeProration'
  | 'chargeProratedPrice'
  | 'chargeFullPrice'
  | 'withoutProration'
  | 'deferred';

/**
 * **Android.** Replaces a subscription the customer already has, for an
 * upgrade, downgrade or base plan switch. Without it Google Play starts a
 * second subscription and bills for both. On iOS the App Store handles plan
 * changes within a subscription group itself.
 */
export interface RevFoxSubscriptionReplacement {
  /**
   * The subscription being replaced: `productId` or `productId:basePlanId`, as
   * `RevFoxPurchaseStatus.productId` reports it.
   */
  oldProductId: string;
  mode: RevFoxReplacementMode;
}

/** The options of `RevFox.purchase`. Each says which platform it applies to. */
export interface RevFoxPurchaseOptions {
  /**
   * One of the product's offers. Without it the product's
   * `introductoryOffer` applies, if any.
   * - Android: any of its Play offers.
   * - iOS: a `promotionalOffers` entry, which the RevFox backend signs with
   *   the app's In-App Purchase key, or one of `eligibleWinBackOffers`. Can't
   *   be combined with `promoOffer`.
   */
  offer?: RevFoxOffer | null;

  /** **iOS.** A promotional offer signed by your own server. */
  promoOffer?: RevFoxPromoOffer | null;

  /**
   * **iOS.** A UUID tying the purchase to your own account. Defaults to the
   * anonymous customer id.
   */
  appAccountToken?: string | null;

  /**
   * **Android.** Ties the purchase to your own account. Defaults to the
   * anonymous customer id. No personal data.
   */
  obfuscatedAccountId?: string | null;

  /**
   * **Android.** Set when the price was personalised by automated
   * decision-making, so Google Play shows the disclosure EU law requires.
   */
  isPersonalizedPrice?: boolean;

  /**
   * **Android.** The subscription this one replaces, for an upgrade,
   * downgrade or base plan switch. Without it Google Play starts a second
   * subscription and bills for both. Throws `old_subscription_not_found` when
   * this Google account doesn't own it.
   */
  replacing?: RevFoxSubscriptionReplacement | null;
}

/**
 * What `RevFox.purchase` ended with. Switch over `status`:
 *
 * ```ts
 * const result = await RevFox.purchase(product);
 * switch (result.status) {
 *   case 'success':
 *     unlock(result.customer.benefits);
 *     break;
 *   case 'cancelled':
 *     break;
 *   case 'pending':
 *     showPendingNotice();
 * }
 * ```
 */
export type RevFoxPurchaseResult =
  RevFoxPurchaseSuccess | RevFoxPurchaseCancelled | RevFoxPurchasePending;

/**
 * The store approved the purchase. This is returned even if the backend could
 * not be reached; the customer is then derived from what the device can prove
 * and the purchase is reported on a later launch.
 */
export interface RevFoxPurchaseSuccess {
  status: 'success';
  transaction: RevFoxTransaction;
  customer: RevFoxCustomer;
}

export interface RevFoxPurchaseCancelled {
  status: 'cancelled';
}

/**
 * The payment needs the customer to finish it elsewhere, such as Ask to Buy or
 * cash at a store. It arrives through the customer update listeners once it
 * completes.
 */
export interface RevFoxPurchasePending {
  status: 'pending';
}

/**
 * **iOS.** A purchase the customer started on the App Store, from a promoted
 * in-app purchase or an in-app event. Nothing is bought until you call
 * `RevFox.purchase(intent.product, { offer: intent.offer })`.
 */
export interface RevFoxPurchaseIntent {
  product: RevFoxProduct;

  /** The offer the App Store promoted with the product, on iOS 18 and later. */
  offer: RevFoxOffer | null;
}

// endregion

// region Store UI

/**
 * Why the App Store wants to show the customer a message. **iOS**; Google
 * Play's in-app messages have no types.
 *
 * - `billingIssue`: a renewal failed; the customer can update their payment
 *   method.
 * - `priceIncreaseConsent`: a subscription's price is going up and needs the
 *   customer's consent.
 * - `winBackOffer`: a win-back offer for a lapsed subscriber. iOS 18 and later.
 * - `generic`: any other reason.
 */
export type RevFoxStoreMessageType =
  'billingIssue' | 'priceIncreaseConsent' | 'winBackOffer' | 'generic';

/**
 * What the customer did on the refund request sheet: `success` means the
 * request went to Apple, which decides the refund.
 */
export type RevFoxRefundRequestStatus = 'success' | 'userCancelled';

/** **iOS 16 and later.** Apple's signed record of this Apple ID getting the app. */
export interface RevFoxAppTransaction {
  /**
   * The `CFBundleVersion` the customer first downloaded. Apps that moved from
   * paid to subscriptions compare it to keep paying customers' access. Always
   * `"1.0"` in the sandbox.
   */
  originalAppVersion: string;
  originalPurchaseDate: Date;

  /** The `CFBundleVersion` installed now. */
  appVersion: string;
  environment: RevFoxEnvironment;
}

// endregion
