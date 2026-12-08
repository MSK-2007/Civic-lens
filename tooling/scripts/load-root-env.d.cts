export interface LoadRootEnvResult {
  loaded: boolean;
  path: string;
  keysLoaded: string[];
}

export function loadRootEnv(repoRoot: string): LoadRootEnvResult;
