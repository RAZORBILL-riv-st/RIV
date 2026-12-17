import crypto from "node:crypto";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  // eslint-disable-next-line no-var
  var __razorbillPgPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (url) return url;
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("DATABASE_URL is not configured in the server environment.");
  }
  return "postgresql://postgres:postgres@127.0.0.1:5432/razorbill";
}

function shouldUseSsl(url: string): boolean {
  return (
    url.includes("supabase.co") ||
    url.includes("supabase.com") ||
    url.includes("sslmode=require") ||
    process.env.PGSSL === "true"
  );
}

export function getPool(): Pool {
  if (!globalThis.__razorbillPgPool) {
    const url = getDatabaseUrl();
    globalThis.__razorbillPgPool = new Pool({
      connectionString: url,
      ssl: shouldUseSsl(url) ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    });
  }
  return globalThis.__razorbillPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getPool();
  const result = await pool.query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDbHealth(): Promise<{
  connected: boolean;
  configured: boolean;
  latencyMs: number;
  database: string;
  provider: "supabase" | "postgresql";
  error?: string;
}> {
  const start = Date.now();
  const configured = isDatabaseConfigured();
  const rawUrl = process.env.DATABASE_URL?.trim() ?? "";
  const provider =
    rawUrl.includes("supabase.co") || rawUrl.includes("supabase.com")
      ? "supabase"
      : "postgresql";

  try {
    const row = await queryOne<{ db: string }>("SELECT current_database() AS db");
    return {
      connected: true,
      configured,
      latencyMs: Date.now() - start,
      database: row?.db ?? "postgres",
      provider,
    };
  } catch (err) {
    return {
      connected: false,
      configured,
      latencyMs: Date.now() - start,
      database: "postgres",
      provider,
      error: err instanceof Error ? err.message : "Database unreachable",
    };
  }
}

export function newId(prefix: string): string {
  const token = crypto.randomUUID().replace(/-/g, "").slice(0, 14);
  return `${prefix}_${token}`;
}
