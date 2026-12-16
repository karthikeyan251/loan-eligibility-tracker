export function databaseUrl(forMigration = false) {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const value = process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL;
  if (!value) return undefined;
  const url = new URL(value);
  // Keep application tables outside the schemas exposed by Supabase Data API.
  url.searchParams.set("schema", "loanwise");
  if (forMigration && url.hostname.endsWith(".pooler.supabase.com")) {
    url.port = "5432";
    url.searchParams.delete("pgbouncer");
  }
  return url.toString();
}
