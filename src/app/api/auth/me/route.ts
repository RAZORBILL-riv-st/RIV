import { NextRequest, NextResponse } from "next/server";
import { getSessionAuthContext, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { isDatabaseConfigured, queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const [ctx, countRow] = await Promise.all([
      getSessionAuthContext(req),
      queryOne<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM app_users"),
    ]);

    const userCount = Number(countRow?.cnt ?? "0");

    if (!ctx) {
      return NextResponse.json(
        {
          authenticated: false,
          user: null,
          needsInitialAdmin: userCount === 0,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: ctx,
      needsInitialAdmin: false,
    });
  } catch (err) {
    const configured = isDatabaseConfigured();
    const message = safeErrorMessage(
      err,
      configured
        ? "Database is temporarily unreachable. Check PostgreSQL / Supabase connectivity."
        : "Database is not configured. Set DATABASE_URL in your server environment variables.",
      "auth/me"
    );
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
        dbUnavailable: true,
        error: configured ? "DATABASE_UNREACHABLE" : "DATABASE_NOT_CONFIGURED",
        message,
      },
      { status: 503 }
    );
  }
}
