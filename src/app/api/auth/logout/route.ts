import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  clearSessionCookie,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";

export async function POST(req: NextRequest) {
  const originErr = checkSameOrigin(req);
  if (originErr) return originErr;

  try {
    await ensureDatabaseReady();
    const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      await revokeSessionToken(rawToken);
    }
  } catch {
    // Clear cookie even if DB cleanup had an issue
  }
  const res = NextResponse.json({ loggedOut: true });
  clearSessionCookie(res, req);
  return res;
}
