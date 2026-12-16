import { extname } from "node:path";

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const mimeByExt: Record<string, string> = {
  ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
};
const signatures: Record<string, Buffer> = {
  "application/pdf": Buffer.from("%PDF-"),
  "image/png": Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  "image/jpeg": Buffer.from([255, 216, 255]),
};

export function validateDocument(name: string, mime: string, bytes: Buffer) {
  const extension = extname(name).toLowerCase();
  const expected = mimeByExt[extension];
  if (bytes.length < 1 || bytes.length > MAX_DOCUMENT_BYTES) return { error: "Choose a non-empty file of 5 MB or less." } as const;
  if (!expected || (mime && mime !== "application/octet-stream" && mime !== expected) ||
      !bytes.subarray(0, signatures[expected].length).equals(signatures[expected])) {
    return { error: "Choose a PDF, JPG, or PNG whose file content matches its extension." } as const;
  }
  const leaf = name.split(/[/\\]/).pop() ?? "document";
  const base = leaf.slice(0, -extension.length).replace(/[^\p{L}\p{N} ._-]/gu, "_").trim().slice(0, 90) || "document";
  return { fileName: base + extension, mimeType: expected } as const;
}

export async function readDocumentForm(request: Request) {
  const max = MAX_DOCUMENT_BYTES + 32 * 1024;
  if (Number(request.headers.get("content-length")) > max) throw new RangeError("Document exceeds 5 MB.");
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RangeError("Document exceeds 5 MB.");
    }
    chunks.push(chunk.value);
  }
  const body = new Uint8Array(Buffer.concat(chunks));
  return new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
}
