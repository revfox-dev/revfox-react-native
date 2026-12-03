# RevFox for React Native

Open-source in-app purchase and subscription infrastructure for React Native.

This package is a thin bridge to the native RevFox SDKs:
[revfox-ios](https://github.com/revfox-dev/revfox-ios) (StoreKit 2) and
[revfox-android](https://github.com/revfox-dev/revfox-android) (Play Billing 8). They
report purchases to a RevFox backend **you** run, and tell you what each customer is
entitled to. There is no vendor in the middle: you point the SDK at your own server with
one URL, and the data stays yours.

It is headless by design, with no paywall UI. You get products, entitlements and customer
update listeners, and you build whatever screen you want on top. The API matches the
[Flutter plugin](https://github.com/revfox-dev/revfox-flutter)'s.

## Requirements

- React Native 0.82+ (the New Architecture; this is a Turbo Module)
- iOS 15.1+ (React Native's own minimum; RevFox needs 15.0)
- Android 7.0 (API 24)+
- A running [RevFox backend](https://github.com/revfox-dev/revfox)

## Installation

```sh
npm install @revfox/react-native
# or
yarn add @revfox/react-native
```

**iOS.** Install the pods: `cd ios && pod install`.

**Android.** Nothing to do. The native SDK comes from Maven Central, which React Native apps
already use. To take it from [JitPack](https://jitpack.io) instead, add this to
`android/gradle.properties`:

```properties
revfox.useJitPack=true
```

The package then adds the JitPack repository itself. If your `settings.gradle` sets
`RepositoriesMode.FAIL_ON_PROJECT_REPOS`, add `maven { url "https://jitpack.io" }` to its
`dependencyResolutionManagement` repositories.

**Expo.** RevFox has native code, so it runs in a [development build](https://docs.expo.dev/develop/development-builds/introduction/)
(`npx expo prebuild`, then `npx expo run:ios`), not in Expo Go.

## Quick start

Configure once, as early in launch as you can:

```ts
import { Platform } from 'react-native';
import RevFox from '@revfox/react-native';

if (__DEV__) {
  await RevFox.setLogLevel('debug'); // every request and response
}

await RevFox.configure({
  apiKey: Platform.OS === 'ios' ? 'your-ios-api-key' : 'your-android-api-key',
  baseUrl: 'https://revfox.your-domain.com',
});
```

Fetch what you sell, and sell it:

```ts
const pkg = (await RevFox.getPackages()).current!;

const result = await RevFox.purchase(pkg.monthly!);
switch (result.status) {
  case 'success':
    console.log('unlocked', result.customer.benefits);
    break;
  case 'cancelled':
    break;
  case 'pending':
    console.log('waiting for payment');
}
```

React to what the customer is entitled to, from anywhere. A listener is called with the
cached customer right away, when there is one, and on every change:

```tsx
const [isPro, setPro] = useState(false);

useEffect(
  () =>
    RevFox.addCustomerUpdateListener((customer) =>
      setPro(customer.benefits.includes('pro'))
    ),
  []
);
```

`addCustomerUpdateListener` returns a function that removes the listener, so it can be
returned from `useEffect` as is. `RevFox.removeCustomerUpdateListener(listener)` does the
same.

And when they sign in, carry their purchases over:

```ts
await RevFox.logIn('user_123');
// ...and when they sign out:
await RevFox.logOut();
```

Describe the customer on the dashboard. App version, locale and storefront are reported
automatically; anything personal is only sent when you set it:

```ts
await RevFox.setEmail('ada@example.com');
await RevFox.setPushToken(token);
await RevFox.setAttributes({ plan: 'team' });
```

Every failure is a `RevFoxError` whose `code` matches the native SDKs. `RevFoxErrorCode` has a
constant for each, such as `RevFoxErrorCode.purchaseNotAllowed` or
`RevFoxErrorCode.storeProblem`, and both stores report the same code where they have an
equivalent failure. `userInfo` holds what the store or backend said.

```ts
import { RevFoxError, RevFoxErrorCode } from '@revfox/react-native';

try {
  await RevFox.purchase(product);
} catch (e) {
  if (e instanceof RevFoxError && e.code === RevFoxErrorCode.productAlreadyPurchased) {
    await RevFox.restorePurchases();
  }
}
```

## Offers and plan changes

`product.introductoryOffer` is what a purchase applies by default, present only while the
customer can take it (`product.isEligibleForIntroOffer`). Each offer lists its discounted
`phases`, and on Android its Play Console `tags`. Pass any offer as
`purchase(product, { offer })`:

- **Android:** any of the product's Play offers.
- **iOS:** a promotional offer, which your RevFox server signs, or one of
  `RevFox.eligibleWinBackOffers(product)` (iOS 18 and later).

On Android, change plan by passing the subscription being replaced. Without it Play starts a
second subscription:

```ts
await RevFox.purchase(yearly, {
  replacing: { oldProductId: 'pro:monthly', mode: 'withTimeProration' },
});
```

## Store sheets and messages

- `RevFox.showStoreMessages()`: StoreKit messages on iOS, Google Play's in-app messages (such
  as a declined payment) on Android. They show on their own unless
  `showStoreMessagesAutomatically: false`.
- `RevFox.showManageSubscriptions()`: Apple's sheet, or Play's subscriptions page.
- iOS only: `presentOfferCodeRedeemSheet()`, `beginRefundRequest(purchase)`,
  `appTransaction()`, and `RevFox.addPurchaseIntentListener` for purchases started on the App
  Store. These throw `unsupported_platform` on Android, and purchase intent listeners are never
  called there.

## Observer mode

Keep your own purchase code (for example `react-native-iap`), set
`transactionFinisher: 'manual'`, and report each completed purchase. RevFox then never
finishes, acknowledges or consumes anything.

```ts
// iOS: the StoreKit transaction id
await RevFox.submitAppStoreTransaction(purchase.transactionId);

// Android: the Play purchase, once its state is PURCHASED
await RevFox.submitPlayStorePurchase({
  originalJson: purchase.dataAndroid,
  signature: purchase.signatureAndroid,
});
```

## Platform differences

The TypeScript API covers both SDKs. Where they differ, the option is documented as iOS- or
Android-only and ignored on the other platform.

| | iOS | Android |
|---|---|---|
| Product ids | App Store product id | `productId:basePlanId` per subscription base plan; plain id for one-time products |
| `purchase(product, { offer })` | A promotional offer your RevFox server signs, or a win-back offer | One of the product's Play offers |
| `purchase(product, { promoOffer })` | Promotional offer signed by your own server, signature in base64 | — |
| `purchase(product, { isPersonalizedPrice, replacing })` | ignored | Personalised-price disclosure; plan change |
| `introductoryOffer` | App Store introductory offer, while eligible | Eligible offer with the longest free trial, then the lowest intro cost |
| Offer `phases`, `tags` | One phase; no tags | Up to two discounted phases; Play Console tags |
| Account link | `appAccountToken` (a UUID) | `obfuscatedAccountId` |
| `environment` in the configuration | — (from the signature) | Overrides debuggable → sandbox, release → production |
| `consumableProductIds` | — (StoreKit knows) | Products RevFox consumes rather than acknowledges |
| `setPushToken` | APNs token as hex (`messaging().getAPNSToken()`) | FCM registration token |
| `setTrackingAuthorizationStatus` | ATT status | ignored |
| `enableAdServicesAttributionTokenCollection` | Apple Search Ads attribution | ignored |
| `collectDeviceIdentifiers` | IDFV, plus IDFA and tracking answer with AdSupport and permission | Google advertising ID, with `play-services-ads-identifier` |
| `setAutomaticDeviceIdentifierCollectionEnabled` | Whether attribution ID setters also collect device identifiers (on by default) | same |

## Privacy

The iOS SDK ships a privacy manifest for what it collects on its own (purchase history, not linked
to the user's identity, not used for tracking). Your own customer IDs and `collectDeviceIdentifiers`
(the IDFV) are yours to declare, like other data you pass in. So is data you pass to setters such
as `setEmail` or the attribution and integration ID setters, in App Store Connect and Google Play's
Data safety form; the [iOS](https://github.com/revfox-dev/revfox-ios#privacy) and
[Android](https://github.com/revfox-dev/revfox-android#privacy) READMEs list the category for each.

## Documentation

The full guide is at [revfox.dev/docs-react-native.html](https://revfox.dev/docs-react-native.html),
and the [RevFox docs](https://revfox.dev/docs.html) cover the server, webhooks and the server API.
The example app is in [`example`](example/); see [CONTRIBUTING.md](CONTRIBUTING.md) to build it.

## License

MIT, copyright (c) 2026 The RevFox Authors, listed in [AUTHORS](AUTHORS). See [LICENSE](LICENSE).

Contributions are welcome under the MIT license; see [CONTRIBUTING.md](CONTRIBUTING.md).
