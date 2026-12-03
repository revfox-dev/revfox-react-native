# Contributing

Thanks for helping improve the RevFox React Native SDK. Bug reports, ideas and pull requests are all welcome.

## License of contributions

By opening a pull request you agree that your contribution is licensed under this repository's
[MIT license](LICENSE), like the rest of the SDK. There is nothing to sign. Contributing on behalf
of an employer? Make sure you are allowed to.

## Making a change

- For anything larger than a small fix, open an issue first so we can agree on the approach.
- Keep pull requests focused on one change, and include tests where it makes sense.
- Check that everything builds and passes before you push:

```bash
yarn
yarn typecheck && yarn lint && yarn test
```

## Layout

| Path | What it is |
|---|---|
| `src/` | The TypeScript API (`RevFox`), its types, and the codegen spec of the native module (`NativeRevFoxReactNative.ts`) |
| `ios/` | The iOS module: `RevFoxReactNative.mm` conforms to the spec and forwards to `RevFoxBridge.swift`, which wraps [revfox-ios](https://github.com/revfox-dev/revfox-ios) |
| `android/` | The Android module, wrapping [revfox-android](https://github.com/revfox-dev/revfox-android) |
| `example/` | The example app, and `example/harness`, its own small native module |

The native bridges follow the [Flutter plugin](https://github.com/revfox-dev/revfox-flutter): same method
names, arguments and wire form. Keep them in step.

## Building the example

- **iOS:** the podspec takes the RevFox iOS SDK as a Swift package, from the
  [revfox-ios](https://github.com/revfox-dev/revfox-ios) tag it names, through React Native's
  `spm_dependency`. CocoaPods trunk no longer takes new pods.
- **Android:** the SDK comes from Maven Central. To try changes to
  [revfox-android](https://github.com/revfox-dev/revfox-android), run
  `./gradlew :revfox:publishToMavenLocal` in its checkout and uncomment `revfox.useMavenLocal=true`
  in `example/android/gradle.properties`.

Then:

```bash
yarn example ios
yarn example android
```

See [example/README.md](example/README.md) for running it against a backend.
