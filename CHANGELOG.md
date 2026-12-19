## 0.1.3

* Wraps RevFox iOS 0.1.1 and RevFox Android 0.1.2, which connect to the backend over IPv4 when
  the device has it, so the backend records an IPv4 address instead of IPv6.

## 0.1.2

* Android: wraps RevFox Android 0.1.1, which sends a hash of the customer ID to Google Play as the
  purchase's `obfuscatedAccountId`, so the backend can match Play notifications to the customer.

## 0.1.1

* Published from GitHub Actions, with npm provenance. No changes to the package.

## 0.1.0

* Initial release, wrapping RevFox iOS 0.1.0 and RevFox Android 0.1.0, with the same API as the
  Flutter plugin: `RevFox.configure`, `logIn` / `logOut`, `getPackage` / `getPackages` /
  `getProducts`, `purchase` with offers and Android plan changes, `restorePurchases`, observer mode,
  attribute and integration ID setters, store sheets and messages, and customer update, purchase
  intent and log listeners.
* The RevFox iOS SDK comes from its Swift package on GitHub, through React Native's
  `spm_dependency`: CocoaPods trunk no longer takes new pods.
* A Turbo Module for the New Architecture, React Native 0.82 and later. Customers report
  `$sdk_version` as `react-native <version>`.
