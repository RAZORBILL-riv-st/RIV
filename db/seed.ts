import fs from "node:fs";
import path from "node:path";
import type { Pool } from "pg";

/**
 * Applies the PostgreSQL/Supabase schema idempotently without inserting any demo or mockup data.
 */
export async function ensureSchemaReady(pool: Pool): Promise<{
  tenantCount: number;
  userCount: number;
}> {
  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  await pool.query(schemaSql);

  const [tenantRes, userRes] = await Promise.all([
    pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM tenants"),
    pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM app_users"),
  ]);

  return {
    tenantCount: Number(tenantRes.rows[0]?.cnt ?? "0"),
    userCount: Number(userRes.rows[0]?.cnt ?? "0"),
  };
}
