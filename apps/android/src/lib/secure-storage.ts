import * as SecureStore from 'expo-secure-store';

const CHUNK_SIZE = 1800;

export interface SecureStoreBackend {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
}

function chunkKey(key: string, index: number): string {
  return `${key}__chunk_${index}`;
}

function countKey(key: string): string {
  return `${key}__chunk_count`;
}

export function createChunkedSecureStoreAdapter(backend: SecureStoreBackend) {
  return {
    async getItem(key: string): Promise<string | null> {
      const rawCount = await backend.getItemAsync(countKey(key));
      if (!rawCount) {
        return backend.getItemAsync(key);
      }

      const total = Number.parseInt(rawCount, 10);
      if (!Number.isFinite(total) || total <= 0) {
        return null;
      }

      const parts: string[] = [];
      for (let i = 0; i < total; i++) {
        const part = await backend.getItemAsync(chunkKey(key, i));
        if (part === null) {
          return null;
        }
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      await this.removeItem(key);

      if (value.length <= CHUNK_SIZE) {
        await backend.setItemAsync(key, value);
        return;
      }

      const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
      await backend.setItemAsync(countKey(key), String(totalChunks));
      for (let i = 0; i < totalChunks; i++) {
        const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        await backend.setItemAsync(chunkKey(key, i), slice);
      }
    },

    async removeItem(key: string): Promise<void> {
      const rawCount = await backend.getItemAsync(countKey(key));
      if (rawCount) {
        const total = Number.parseInt(rawCount, 10);
        if (Number.isFinite(total) && total > 0) {
          for (let i = 0; i < total; i++) {
            await backend.deleteItemAsync(chunkKey(key, i));
          }
        }
        await backend.deleteItemAsync(countKey(key));
      }
      await backend.deleteItemAsync(key);
    },
  };
}

/**
 * Chunked SecureStore adapter for Supabase auth sessions on Android.
 * Prevents hitting Android Keystore's 2048-byte per-entry limit.
 */
export const expoSecureStoreAdapter = createChunkedSecureStoreAdapter(SecureStore);
