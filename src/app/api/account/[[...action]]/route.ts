import { z } from "zod";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import { passwordPolicySchema } from "@/lib/validators/auth";
import { buildImportStorageKey } from "@/lib/import/storage-key";
import { getStorageProvider } from "@/lib/storage";
import { prisma } from "@/lib/db/prisma";

type Context = { params: Promise<{ action?: string[] }> };
const credential = z.string().min(1).refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password is too long.");
const deletion = z.object({ password: credential, confirmation: z.literal("DELETE") }).strict();
const passwordChange = z.object({
  password: credential, newPassword: passwordPolicySchema.refine(value => Buffer.byteLength(value, "utf8") <= 72),
  confirmPassword: credential,
}).strict().refine(values => values.newPassword === values.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

async function verifyAccount(userId: string, password: string) {
  const key = "account-credential:" + userId;
  const attempt = checkRateLimit(key);
  if (!attempt.allowed) return { response: fail("RATE_LIMITED", "Wait before trying your password again.", 429) };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { response: fail("INVALID_PASSWORD", "Current password is incorrect.", 403) };
  }
  resetRateLimit(key);
  return { hash: user.passwordHash };
}

export async function POST(_request: Request, { params }: Context) {
  const action = (await params).action ?? [];
  if (action.length !== 1 || action[0] !== "export") return fail("NOT_FOUND", "Account endpoint not found.", 404);
  try {
    const user = await getSessionUser();
    if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
    const data = await prisma.user.findUnique({ where: { id: user.id }, select: {
      name: true, email: true, role: true, createdAt: true, profile: true,
      transactions: true, imports: true, importPresets: true, calculations: true, notifications: true,
      applications: { include: {
        history: { select: { fromStatus: true, toStatus: true, changedByRole: true, comment: true, createdAt: true } },
        documents: { select: { id: true, documentType: true, status: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true } },
      } },
    } });
    if (!data) return fail("NOT_FOUND", "Account not found.", 404);
    return new Response(JSON.stringify({ exportedAt: new Date(), data }, null, 2), { headers: {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Disposition": 'attachment; filename="loanwise-account.json"',
    } });
  } catch {
    return fail("INTERNAL_ERROR", "Unable to export the account.", 500);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const action = (await params).action ?? [];
  if (action.length !== 1 || action[0] !== "password") return fail("NOT_FOUND", "Account endpoint not found.", 404);
  try {
    const user = await getSessionUser();
    if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
    const input = passwordChange.safeParse(await request.json().catch(() => null));
    if (!input.success) return zodErrorResponse(input.error);
    const proof = await verifyAccount(user.id, input.data.password);
    if (proof.response) return proof.response;
    const passwordHash = await hashPassword(input.data.newPassword);
    const update = await prisma.user.updateMany({ where: { id: user.id, passwordHash: proof.hash }, data: { passwordHash } });
    return update.count ? ok({ changed: true }) : fail("CONFLICT", "The account changed. Sign in again.", 409);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to change the password.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  if ((await params).action?.length) return fail("NOT_FOUND", "Account endpoint not found.", 404);
  try {
    const user = await getSessionUser();
    if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
    const input = deletion.safeParse(await request.json().catch(() => null));
    if (!input.success) return zodErrorResponse(input.error);
    const proof = await verifyAccount(user.id, input.data.password);
    if (proof.response) return proof.response;

    const [documents, imports] = await Promise.all([
      prisma.document.findMany({ where: { application: { userId: user.id }, storageKey: { not: null } }, select: { storageKey: true } }),
      prisma.transactionImport.findMany({ where: { userId: user.id, fileType: { in: ["csv", "xlsx", "pdf"] } }, select: { id: true, fileType: true } }),
    ]);
    const keys = new Set([
      ...documents.flatMap(row => row.storageKey ? [row.storageKey] : []),
      ...imports.map(row => buildImportStorageKey(user.id, row.id, row.fileType)),
    ]);
    if (keys.size) {
      try {
        const storage = getStorageProvider();
        for (const key of keys) await storage.deleteObject(key);
      } catch {
        return fail("STORAGE_ERROR", "Some private files could not be deleted. Retry to finish account deletion.", 503);
      }
    }
    const result = await prisma.user.deleteMany({ where: { id: user.id, passwordHash: proof.hash } });
    return result.count ? ok({ deleted: true }) : fail("CONFLICT", "The account changed. Sign in and retry.", 409);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to delete the account.", 500);
  }
}
