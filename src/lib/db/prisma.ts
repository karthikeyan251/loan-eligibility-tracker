import { databaseUrl } from "./connection";
import { supabaseCa } from "./supabase-ca";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const connectionString = databaseUrl();
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }
  const url = new URL(connectionString);
  const schema = url.searchParams.get("schema") ?? undefined;
  const useSupabaseCa = !process.env.DATABASE_URL && url.hostname.endsWith(".pooler.supabase.com");
  if (useSupabaseCa) url.searchParams.delete("sslmode");
  const adapter = new PrismaPg({
    connectionString: url.toString(),
    ssl: useSupabaseCa ? { ca: supabaseCa, rejectUnauthorized: true } : undefined,
  }, { schema });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

