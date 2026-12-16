import { prisma } from "@/lib/db/prisma";
import { credentialVersion } from "@/lib/auth/password";
import { auth } from "@/lib/auth";
import type { Role } from "@/generated/prisma/enums";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    return null;
  }
  const current = await prisma.user.findUnique({ where: { id: session.user.id }, select: {
    id: true, name: true, email: true, role: true, passwordHash: true,
  } });
  if (!current || session.user.credentialVersion !== credentialVersion(current.passwordHash)) return null;
  const { id, name, email, role } = current;
  return { id, name, email, role };
}

export function isAdminRole(role?: string | null): boolean {
  return role === "ADMIN";
}

