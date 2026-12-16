import { LocalDiskStorageProvider } from "./local";
import { SupabaseStorageProvider } from "./supabase";
import type { StorageProvider } from "./types";

let singleton: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (singleton) return singleton;
  const provider = process.env.STORAGE_PROVIDER || "local";
  if (provider === "supabase") {
    const { SUPABASE_URL, SUPABASE_STORAGE_BUCKET, SUPABASE_SERVICE_ROLE_KEY } = process.env;
    if (!SUPABASE_URL || !SUPABASE_STORAGE_BUCKET || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Private Supabase storage is not configured.");
    }
    singleton = new SupabaseStorageProvider(new URL(SUPABASE_URL), SUPABASE_STORAGE_BUCKET, SUPABASE_SERVICE_ROLE_KEY);
  } else if (provider === "local" && process.env.NODE_ENV !== "production") {
    singleton = new LocalDiskStorageProvider();
  } else throw new Error("Configure a private storage provider for production.");
  return singleton;
}
