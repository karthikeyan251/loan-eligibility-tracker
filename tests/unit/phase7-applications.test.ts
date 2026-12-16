import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignedToken, verifySignedToken } from "@/lib/storage/local";
import { SupabaseStorageProvider } from "@/lib/storage/supabase";
import { editableApplication, missingDocuments } from "@/lib/applications/checklist";
import { MAX_DOCUMENT_BYTES, readDocumentForm, validateDocument } from "@/lib/applications/document-file";
import { applicationFields, applicationPatch } from "@/lib/applications/validation";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Phase 7 document and application guards", () => {
  it("validates private document signatures, file sizes and safe names", () => {
    expect(validateDocument("../../résumé.pdf", "application/pdf", Buffer.from("%PDF-1.4"))).toEqual({ fileName: "résumé.pdf", mimeType: "application/pdf" });
    expect(validateDocument("spoof.png", "image/png", Buffer.from("%PDF-1.4"))).toHaveProperty("error");
    expect(validateDocument("test.pdf", "text/html", Buffer.from("%PDF-1.4"))).toHaveProperty("error");
    expect(validateDocument("test.pdf", "application/pdf", Buffer.alloc(MAX_DOCUMENT_BYTES + 1))).toHaveProperty("error");
    expect(validateDocument("photo.jpg", "image/jpeg", Buffer.from([255, 216, 255, 1]))).toHaveProperty("fileName", "photo.jpg");
  });

  it("rejects oversized multipart bodies before parsing", async () => {
    const request = new Request("http://localhost/upload", { method: "POST", headers: { "Content-Length": String(MAX_DOCUMENT_BYTES * 2) }, body: "ignored" });
    await expect(readDocumentForm(request)).rejects.toThrow(RangeError);
  });

  it("rejects role-controlled status changes and validates checklist status", () => {
    expect(applicationPatch.safeParse({ status: "APPROVED" }).success).toBe(false);
    expect(applicationPatch.safeParse({ submit: true, status: "APPROVED" }).success).toBe(false);
    expect(applicationFields.safeParse({ loanType: "HOME", lenderName: "Sample Bank", requestedAmount: "", interestRate: "", tenureMonths: 60 }).success).toBe(false);
    expect(editableApplication("SUBMITTED")).toBe(false);
    expect(editableApplication("ADDITIONAL_DOCUMENTS_REQUIRED")).toBe(true);
    expect(missingDocuments([
      { documentType: "IDENTITY_PROOF", status: "VERIFIED" },
      { documentType: "BANK_STATEMENT", status: "REJECTED" },
      { documentType: "ADDRESS_PROOF", status: "UPLOADED" },
    ])).toEqual(["BANK_STATEMENT"]);
  });

  it("rejects expired, modified and oversized signed document links", () => {
    vi.stubEnv("AUTH_SECRET", "phase-7-signed-link-test");
    const details = { key: "loan-documents/test", fileName: "id.pdf", mimeType: "application/pdf" };
    const token = createSignedToken({ ...details, exp: Date.now() + 5000 });
    expect(verifySignedToken(token)).toMatchObject(details);
    expect(verifySignedToken("x" + token)).toBeNull();
    expect(verifySignedToken(createSignedToken({ ...details, exp: Date.now() - 1 }))).toBeNull();
    expect(verifySignedToken(token.repeat(500))).toBeNull();
  });

  it("uses authenticated Supabase object access and encodes storage keys", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ public: false })).mockImplementation(() => Promise.resolve(new Response("content")));
    vi.stubGlobal("fetch", fetcher);
    const storage = new SupabaseStorageProvider(new URL("https://test.supabase.co"), "private", "unit-test-token");
    await storage.putObject({ key: "loan-documents/test data", contentType: "application/pdf", body: Buffer.from("content") });
    await expect(storage.getObject("loan-documents/test data")).resolves.toEqual(Buffer.from("content"));
    await storage.deleteObject("loan-documents/test data");
    expect(fetcher.mock.calls.map(([url, options]) => [url.pathname, options.method ?? "GET"])).toEqual([
      ["/storage/v1/bucket/private", "GET"],
      ["/storage/v1/object/private/loan-documents/test%20data", "POST"],
      ["/storage/v1/object/authenticated/private/loan-documents/test%20data", "GET"],
      ["/storage/v1/object/private", "DELETE"],
    ]);
    expect(fetcher.mock.calls[2][1].headers.Authorization).toBe("Bearer unit-test-token");
  });
});
