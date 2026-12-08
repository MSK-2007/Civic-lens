const path = require('node:path');
const { loadRootEnv } = require('../../tooling/scripts/load-root-env.cjs');

module.exports = function (api) {
  loadRootEnv(path.resolve(__dirname, '../..'));
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
