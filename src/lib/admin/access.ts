import { fail } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";

export async function adminAccess() {
  const user = await getSessionUser();
  if (!user) return { response: fail("UNAUTHORIZED", "Authentication required.", 401) };
  return user.role === "ADMIN" ? { user } : { response: fail("FORBIDDEN", "Administrator access required.", 403) };
}
