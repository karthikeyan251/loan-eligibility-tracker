import { getStorageProvider } from "@/lib/storage";

export async function removeStoredObject(key: string | null) {
  if (!key) return;
  try {
    await getStorageProvider().deleteObject(key);
  } catch {
    console.warn("A private document object could not be removed.");
  }
}
