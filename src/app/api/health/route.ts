import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { checkDbHealth } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  let dbReady = false;

  try {
    await ensureDatabaseReady();
    dbReady = true;
  } catch {
    dbReady = false;
  }

  const health = await checkDbHealth();
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host") ||
    "localhost:3333";

  return NextResponse.json({
    service: "razorbill-internal-platform",
    host,
    status: health.connected && dbReady ? "HEALTHY" : "DEGRADED",
    postgres: {
      connected: health.connected,
      configured: health.configured,
      latencyMs: health.latencyMs,
      provider: health.provider,
      schemaReady: dbReady,
    },
    mediaPlane: {
      origin: "AWS S3 Private Buckets (OAC Enforced)",
      edge: "CloudFront Signed URLs & Signed Cookies",
    },
    timestamp: new Date().toISOString(),
  });
}

