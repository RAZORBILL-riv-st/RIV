import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { ensureSchemaReady } from "./seed";

function loadLocalEnvUrl(): string | undefined {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return undefined;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("DATABASE_URL=")) {
      return trimmed.slice("DATABASE_URL=".length).trim();
    }
  }
  return undefined;
}

function shouldUseSsl(url: string): boolean {
  return (
    url.includes("supabase.co") ||
    url.includes("supabase.com") ||
    url.includes("sslmode=require")
  );
}

async function main() {
  const dbUrl = process.env.DATABASE_URL ?? loadLocalEnvUrl();
  if (!dbUrl) {
    throw new Error(
      "DATABASE_URL is not set. Configure your Supabase PostgreSQL connection string in .env.local."
    );
  }

  const ssl = shouldUseSsl(dbUrl) ? { rejectUnauthorized: false } : undefined;
  const pool = new Pool({ connectionString: dbUrl, ssl });
  try {
    const result = await ensureSchemaReady(pool);
    console.log(
      `Supabase/PostgreSQL schema verified (${result.tenantCount} tenants, ${result.userCount} users).`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Database setup failed:", err);
  process.exit(1);
});
