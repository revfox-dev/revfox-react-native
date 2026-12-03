# Documentation

This SDK is documented on the RevFox docs site, in the sibling `../revfox-landing` checkout: `docs-react-native.html`, published at https://revfox.dev/docs-react-native.html. The README covers the same ground in brief.

When you change the TypeScript API in `src`, or how the SDK behaves (configuration, defaults, purchase flow, identity, restore, attributes, errors, privacy), update `docs-react-native.html` and the README in the same change. If the change alters what the SDK sends to the backend, also update `docs-sdk-protocol.html` there and `docs/sdk-events/README.md` in `../revfox`.

The native bridges in `ios/` and `android/` follow the Flutter plugin in `../revfox-flutter`: the same method names, arguments and wire form. Keep the two in step when either changes.

Document what the code does now, checked against the code. The site's own rules are in `../revfox-landing/AGENTS.md`.

# Build & verify

```bash
yarn typecheck && yarn lint && yarn test
```

Build the example on both platforms after changing native code: see CONTRIBUTING.md.
