import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  checkSameOrigin,
  createSessionForUser,
  recordAudit,
  safeErrorMessage,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { isDatabaseConfigured, queryOne } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import type { ActorRole } from "@/lib/types";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  parseJsonBody,
} from "@/lib/validation";

interface UserAuthRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: ActorRole;
  tenant_id: string | null;
  status: "ACTIVE" | "DISABLED";
}

// Constant-time dummy digest used when account does not exist or is disabled
const DUMMY_SCRYPT_HASH =
  "scrypt$00000000000000000000000000000000$00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000";

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    const clientIp = getClientIp(req);
    const ipLimit = checkRateLimit(`auth-login:${clientIp}`, 20, 60_000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMIT_EXCEEDED", message: "Too many login attempts. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!isValidEmail(email) || !password || password.length > 128) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Valid email and password are required." },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit(`auth-login-email:${email}`, 10, 60_000);
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMIT_EXCEEDED", message: "Too many login attempts for this account. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } }
      );
    }

    try {
      await ensureDatabaseReady();
    } catch (dbErr) {
      return NextResponse.json(
        {
          error: isDatabaseConfigured() ? "DATABASE_UNREACHABLE" : "DATABASE_NOT_CONFIGURED",
          message: safeErrorMessage(
            dbErr,
            isDatabaseConfigured()
              ? "Database is temporarily unreachable. Please try again shortly."
              : "Database is not configured. Set DATABASE_URL in environment variables.",
            "auth/login:db"
          ),
        },
        { status: 503 }
      );
    }

    const user = await queryOne<UserAuthRow>(
      `SELECT id, email, full_name, password_hash, role, tenant_id, status
       FROM app_users WHERE LOWER(email) = $1`,
      [email]
    );

    if (!user || user.status !== "ACTIVE") {
      await verifyPassword(password, DUMMY_SCRYPT_HASH);
      return NextResponse.json(
        { error: "INVALID_CREDENTIALS", message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "INVALID_CREDENTIALS", message: "Invalid email or password." },
        { status: 401 }
      );
    }

    const { rawToken, expiresAt } = await createSessionForUser(user.id, req);

    await recordAudit({
      tenantId: user.tenant_id,
      ctx: {
        actorId: user.id,
        role: user.role,
      },
      action: "AUTH_LOGIN",
      resourceType: "SESSION",
      resourceId: user.id,
      outcome: "ALLOWED",
      details: `Signed in via RIV Login (${user.role}).`,
    });

    const res = NextResponse.json({
      user: {
        actorId: user.id,
        actorName: user.full_name,
        actorEmail: user.email,
        role: user.role,
        scopedTenantId: user.role === "STUDIO_TENANT_ADMIN" ? user.tenant_id : null,
      },
    });
    attachSessionCookie(res, rawToken, expiresAt, req);
    return res;
  } catch (err) {
    return NextResponse.json(
      {
        error: "LOGIN_FAILED",
        message: safeErrorMessage(err, "Login failed.", "auth/login"),
      },
      { status: 500 }
    );
  }
}
