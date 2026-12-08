const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { loadRootEnv } = require('../../tooling/scripts/load-root-env.cjs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

loadRootEnv(monorepoRoot);

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
