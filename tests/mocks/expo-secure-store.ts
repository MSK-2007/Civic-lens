export const mockSecureStoreMemory = new Map<string, string>();

export async function getItemAsync(key: string): Promise<string | null> {
  return mockSecureStoreMemory.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  mockSecureStoreMemory.set(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  mockSecureStoreMemory.delete(key);
}
