const path = require('path');
const pkg = require('../package.json');
const harness = require('./harness/package.json');

module.exports = {
  project: {
    ios: {
      automaticPodsInstallation: true,
    },
  },
  dependencies: {
    // The SDK, from the repository root.
    [pkg.name]: {
      root: path.join(__dirname, '..'),
      platforms: {
        // Codegen script incorrectly fails without this
        // So we explicitly specify the platforms with empty object
        ios: {},
        android: {},
      },
    },
    // The example's own native helpers: see harness/src.
    [harness.name]: {
      root: path.join(__dirname, 'harness'),
      platforms: {
        ios: {},
        android: {},
      },
    },
  },
};
