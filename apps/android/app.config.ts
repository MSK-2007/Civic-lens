import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';
import { loadRootEnv } from '../../tooling/scripts/load-root-env.cjs';

export default ({ config }: ConfigContext): ExpoConfig => {
  loadRootEnv(path.resolve(__dirname, '../..'));

  return {
    ...config,
    name: config.name ?? 'CivicLens',
    slug: config.slug ?? 'civiclens',
  };
};
