import { NextRequest, NextResponse } from "next/server";
import { getSessionAuthContext } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { queryOne } from "@/lib/db";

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
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
        error: "AUTH_STATUS_FAILED",
        message: err instanceof Error ? err.message : "Database unavailable",
      },
      { status: 500 }
    );
  }
}
