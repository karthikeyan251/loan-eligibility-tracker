import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { PutObjectParams, StorageProvider } from "@/lib/storage/types";

const DEFAULT_LOCAL_DIR = ".storage/documents";

function getRootDir(): string {
  const configured = process.env.LOCAL_STORAGE_DIR || DEFAULT_LOCAL_DIR;
  const root = path.resolve(process.cwd(), configured);
  const publicPath = path.resolve(process.cwd(), "public");
  const underPublic = path.relative(publicPath, root);
  const outsidePublic = underPublic === ".." || underPublic.startsWith(".." + path.sep) || path.isAbsolute(underPublic);
  if (!outsidePublic) {
    throw new Error("Store documents outside the public directory.");
  }
  return root;
}

function resolveSafeKeyPath(key: string): string {
  const root = getRootDir();
  const normalizedKey = key.replace(/^[/\\]+/, "");
  const resolved = path.resolve(root, normalizedKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid storage key path traversal attempt");
  }
  return resolved;
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Configure AUTH_SECRET before signing document links.");
  return secret;
}

export function createSignedToken(payload: {
  key: string;
  fileName: string;
  mimeType: string;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedToken(token: string): {
  key: string;
  fileName: string;
  mimeType: string;
  exp: number;
} | null {
  const parts = token.split(".");
  if (token.length > 4096 || parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as {
      key: string;
      fileName: string;
      mimeType: string;
      exp: number;
    };
    if (!Number.isFinite(parsed.exp) || Date.now() >= parsed.exp || typeof parsed.key !== "string") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export class LocalDiskStorageProvider implements StorageProvider {
  async putObject({ key, body }: PutObjectParams): Promise<void> {
    const targetPath = resolveSafeKeyPath(key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, body);
  }

  async getObject(key: string): Promise<Buffer> {
    const targetPath = resolveSafeKeyPath(key);
    return fs.readFile(targetPath);
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = resolveSafeKeyPath(key);
    await fs.rm(targetPath, { force: true });
  }

  async getSignedDownloadUrl({
    key,
    fileName,
    mimeType,
    expiresInSeconds,
  }: {
    key: string;
    fileName: string;
    mimeType: string;
    expiresInSeconds: number;
  }): Promise<string> {
    const cappedTtl = Math.min(300, Math.max(30, expiresInSeconds));
    const token = createSignedToken({
      key,
      fileName,
      mimeType,
      exp: Date.now() + cappedTtl * 1000,
    });
    return `/api/documents/signed?token=${encodeURIComponent(token)}`;
  }
}
