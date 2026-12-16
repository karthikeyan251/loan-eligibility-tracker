import type { DefaultSession } from "next-auth";
import type { Role } from "@/generated/prisma/enums";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      credentialVersion?: string;
    } & DefaultSession["user"];
  }

  interface User {
    role: Role;
    credentialVersion?: string;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    credentialVersion?: string;
  }
}

