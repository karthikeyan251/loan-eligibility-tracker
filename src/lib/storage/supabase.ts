import { LocalDiskStorageProvider } from "./local";
import type { PutObjectParams, StorageProvider } from "./types";

export class SupabaseStorageProvider implements StorageProvider {
  private checkedUntil = 0;
  private readonly signer = new LocalDiskStorageProvider();

  constructor(private readonly origin: URL, private readonly bucket: string, private readonly token: string) {
    if (origin.protocol !== "https:" || origin.username || origin.password) throw new Error("Configure an HTTPS Supabase project URL.");
  }

  private get headers() {
    return { apikey: this.token, Authorization: "Bearer " + this.token };
  }

  private async ensurePrivateBucket() {
    if (Date.now() < this.checkedUntil) return;
    const url = new URL("/storage/v1/bucket/" + encodeURIComponent(this.bucket), this.origin);
    const response = await fetch(url, {
      headers: this.headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
    });
    const bucket = response.ok ? await response.json() as { public?: boolean } : null;
    if (bucket?.public !== false) throw new Error("Configure a private Supabase storage bucket.");
    this.checkedUntil = Date.now() + 60_000;
  }

  private async request(key: string | undefined, method: string, options?: { body: Uint8Array<ArrayBuffer> | string; mime: string }, authenticated = false) {
    await this.ensurePrivateBucket();
    const prefix = "/storage/v1/object/" + (authenticated ? "authenticated/" : "") + encodeURIComponent(this.bucket);
    const url = new URL(prefix + (key ? "/" + key.split("/").map(encodeURIComponent).join("/") : ""), this.origin);
    const response = await fetch(url, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
      headers: { ...this.headers, ...(options && { "Content-Type": options.mime }) },
      body: options?.body,
    });
    if (!response.ok && !(method === "DELETE" && response.status === 404)) throw new Error("Private object storage request failed.");
    return response;
  }

  async putObject({ key, body, contentType }: PutObjectParams) {
    await this.request(key, "POST", { body: new Uint8Array(body), mime: contentType });
  }

  async getObject(key: string) {
    const response = await this.request(key, "GET", undefined, true);
    return Buffer.from(await response.arrayBuffer());
  }

  async deleteObject(key: string) {
    await this.request(undefined, "DELETE", { body: JSON.stringify({ prefixes: [key] }), mime: "application/json" });
  }

  getSignedDownloadUrl(params: Parameters<StorageProvider["getSignedDownloadUrl"]>[0]) {
    return this.signer.getSignedDownloadUrl(params);
  }
}
