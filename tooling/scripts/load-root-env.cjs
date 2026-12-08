const fs = require('node:fs');
const path = require('node:path');

/**
 * Synchronously loads variables from the single monorepo root `.env` file into
 * `process.env` without overriding variables already provided by OS/CI/Vercel/EAS.
 * Never logs or returns secret values.
 */
function loadRootEnv(repoRoot) {
  const envPath = path.resolve(repoRoot, '.env');
  if (!fs.existsSync(envPath)) {
    return { loaded: false, path: envPath, keysLoaded: [] };
  }

  const keysLoaded = [];
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
      keysLoaded.push(key);
    }
  }

  return { loaded: true, path: envPath, keysLoaded };
}

module.exports = { loadRootEnv };
