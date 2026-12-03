# RevFox Example

A React Native harness for exercising the SDK against a RevFox backend. It mirrors the native
[iOS](https://github.com/revfox-dev/revfox-ios/tree/main/Examples/RevFoxExample) and
[Android](https://github.com/revfox-dev/revfox-android/tree/main/sample) examples, and the
[Flutter](https://github.com/revfox-dev/revfox-flutter/tree/main/revfox/example) one, screen for
screen. It uses the same bundle id (`com.revfox.example`) and application id
(`com.revfox.sample`), so it works against the same backend apps.

It consumes the SDK from `..`, so local changes to the package are picked up on the next build,
and the native SDKs as apps get them: the iOS SDK from its GitHub tag, the Android SDK from Maven
Central. [CONTRIBUTING.md](../CONTRIBUTING.md) shows how to build against a local Android SDK. `harness/` is the example's own small native module: it wipes the SDK's storage, logs
next to the native examples, and reads launch options.

## Run the backend

Metro, React Native's bundler, takes port 8081, so run the RevFox API on 8082. From the
[revfox](https://github.com/revfox-dev/revfox) checkout:

```bash
make build
./bin/revfox -target api -api-addr :8082 -seed -config conf/revfox.ini
```

`-seed` fills `data/revfox.db` with an example project. Its apps have no API key, so give them
one:

```bash
sqlite3 data/revfox.db "UPDATE apps SET api_key='rf_ios_dev_local' WHERE id='app1';"
sqlite3 data/revfox.db "UPDATE apps SET api_key='rf_android_dev_local' WHERE id='app2';"
```

## Run the app

From the repository root:

```bash
yarn
yarn example ios
yarn example android
```

Pick a log level, fill in the base URL, API key and (optionally) a customer ID, then tap
**Initialize**. The Status and Customer sections show what the SDK resolved and what the backend
returned. `initialize` runs once per process, so use **Reset local state** and relaunch the app to
replay a first launch. Reloading JavaScript doesn't count as a relaunch.

The app talks to the backend over plain http. iOS allows that through `NSAllowsLocalNetworking`
and Android debug builds through `usesCleartextTraffic`, and the example passes
`allowInsecure: true`. On Android, forward the port so `127.0.0.1` reaches your machine:
`adb reverse tcp:8082 tcp:8082`.

## Products

### iOS

`ios/ReactNativeExample/Products.storekit` is the native example's StoreKit configuration. It
holds the two subscriptions the seeded `pro` package maps to: `example_pro_monthly` and
`example_pro_weekly`. The ReactNativeExample scheme applies it, so products are purchasable
without an App Store Connect app.

Xcode only applies a StoreKit configuration to builds it launches itself. **Run the app from
Xcode** (`open ios/ReactNativeExample.xcworkspace`, then Run) to load products. Under
`yarn example ios`, StoreKit points at the real App Store and **Fetch package** returns zero
products.

### Android

Google Play only returns products to the app that owns them. To fetch and buy your own products,
build the example as your Play Console app in `~/.gradle/gradle.properties`:

```properties
revfox.applicationId=com.your.app
# Only if Play complains about the version: one at or above what you uploaded.
revfox.versionCode=42
```

Your app needs a build on a testing track, and the Google account on the device must be a license
tester. Until then, **Fetch package** fails or loads zero products. On an emulator without a
signed-in Play Store it fails with `store_problem`.

Play also refuses purchases from a debug-signed build (`responseCode 5: Please ensure the app is
signed correctly`). Sign the example with your upload key instead:

```properties
revfox.signing.storeFile=/path/to/upload-keystore.jks
revfox.signing.storePassword=…
revfox.signing.keyAlias=upload
revfox.signing.keyPassword=…
```

## Driving it from the command line

Like the native examples, the app reads launch environment variables on iOS and intent extras on
Android:

| Option | Effect |
| --- | --- |
| `REVFOX_BASE_URL` | Overrides the base URL field |
| `REVFOX_API_KEY` | Overrides the API key field |
| `REVFOX_CUSTOMER_ID` | Initializes as this customer instead of anonymously |
| `REVFOX_PACKAGE_ID` | Overrides the package identifier field |
| `REVFOX_LOG_LEVEL` | `VERBOSE`, `DEBUG`, `INFO`, `WARN` or `ERROR` |
| `REVFOX_RESET` | Clears stored SDK state before initializing |
| `REVFOX_AUTO_INITIALIZE` | Initializes on launch |
| `REVFOX_AUTO_FETCH_PACKAGE` | Fetches the package after initializing |
| `REVFOX_AUTO_PURCHASE` | Buys this product id from the fetched package |

```bash
# iOS simulator: SIMCTL_CHILD_ passes a variable to the app
SIMCTL_CHILD_REVFOX_RESET=1 SIMCTL_CHILD_REVFOX_AUTO_INITIALIZE=1 \
SIMCTL_CHILD_REVFOX_AUTO_FETCH_PACKAGE=1 \
  xcrun simctl launch --terminate-running-process booted com.revfox.example

# Android
adb shell am start -n com.revfox.sample/revfox.reactnative.example.MainActivity \
  --es REVFOX_API_KEY rf_android_dev_local --es REVFOX_RESET 1 \
  --es REVFOX_AUTO_INITIALIZE 1 --es REVFOX_AUTO_FETCH_PACKAGE 1
```

In Xcode, set them under the scheme's Run › Arguments › Environment Variables.

Harness events are logged where the native examples log them, next to the SDK's own requests,
raw response bodies and failures:

```bash
# iOS simulator
xcrun simctl spawn booted log show --last 2m --info --style compact \
  --predicate 'subsystem == "com.revfox.example" OR subsystem == "com.revfox.sdk"'

# Android
adb logcat -s RevFoxExample RevFox
```
