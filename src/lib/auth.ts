import { NextRequest, NextResponse } from "next/server";
import { generateOpaqueToken, sha256Hex } from "./crypto";
import { newId, query, queryOne } from "./db";
import type { ActorRole, AuthContext, TenantRecord } from "./types";

export const SESSION_COOKIE_NAME = "rb_session";
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedUserRow {
  user_id: string;
  email: string;
  full_name: string;
  role: ActorRole;
  tenant_id: string | null;
  status: "ACTIVE" | "DISABLED";
}

/**
 * Strips encrypted storage keys from TenantRecord before returning to API clients.
 */
export function sanitizeTenantForClient(
  tenant: TenantRecord
): Omit<TenantRecord, "storage_access_key_enc" | "storage_secret_key_enc"> {
  const credentialsConfigured = Boolean(
    tenant.storage_access_key_enc && tenant.storage_secret_key_enc
  );
  const {
    storage_access_key_enc: _ak,
    storage_secret_key_enc: _sk,
    ...rest
  } = tenant;
  return {
    ...rest,
    credentials_configured: credentialsConfigured,
  };
}

export async function createSessionForUser(
  userId: string,
  req: NextRequest
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "";
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 240);

  await query(
    `DELETE FROM auth_sessions WHERE user_id = $1 AND expires_at <= NOW()`,
    [userId]
  );

  await query(
    `INSERT INTO auth_sessions (id, user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [newId("ses"), userId, tokenHash, expiresAt.toISOString(), ip, userAgent]
  );

  await query(`UPDATE app_users SET last_login_at = NOW() WHERE id = $1`, [
    userId,
  ]);

  return { rawToken, expiresAt };
}

/**
 * Logs unexpected server errors internally and returns a safe client message without leaking DB internals.
 */
export function safeErrorMessage(
  err: unknown,
  fallback: string,
  context?: string
): string {
  if (context) {
    console.error(`[${context}]`, err);
  }
  return fallback;
}

/**
 * Defense-in-depth CSRF check: when a browser sends an Origin header on a mutating request,
 * require it to match the request's Host/origin.
 */
export function checkSameOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      req.headers.get("host") ||
      req.nextUrl.host
    ).toLowerCase();
    if (originHost !== expectedHost) {
      return NextResponse.json(
        {
          error: "FORBIDDEN_ORIGIN",
          message: "Cross-origin state-changing request rejected.",
        },
        { status: 403 }
      );
    }
    return null;
  } catch {
    return NextResponse.json(
      { error: "FORBIDDEN_ORIGIN", message: "Invalid Origin header." },
      { status: 403 }
    );
  }
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  if (!rawToken) return;
  await query(`DELETE FROM auth_sessions WHERE token_hash = $1`, [
    sha256Hex(rawToken),
  ]);
}

function isHttpsRequest(req?: NextRequest): boolean {
  if (!req) {
    return process.env.NODE_ENV === "production";
  }
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return forwardedProto === "https" || req.nextUrl.protocol === "https:";
}

export function attachSessionCookie(
  res: NextResponse,
  rawToken: string,
  expiresAt: Date,
  req?: NextRequest
) {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(req),
    path: "/",
    maxAge: 0,
  });
}

/**
 * Resolves the authenticated session from the HttpOnly cookie against PostgreSQL.
 * Fails closed (returns null) if no valid active session exists.
 */
export async function getSessionAuthContext(
  req: NextRequest
): Promise<AuthContext | null> {
  const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const row = await queryOne<AuthenticatedUserRow>(
    `SELECT
       u.id AS user_id,
       u.email,
       u.full_name,
       u.role,
       u.tenant_id,
       u.status
     FROM auth_sessions s
     INNER JOIN app_users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.expires_at > NOW()
       AND u.status = 'ACTIVE'`,
    [sha256Hex(rawToken)]
  );

  if (!row) return null;

  return {
    actorId: row.user_id,
    actorName: row.full_name,
    actorEmail: row.email,
    role: row.role,
    scopedTenantId: row.role === "STUDIO_TENANT_ADMIN" ? row.tenant_id : null,
  };
}

export async function recordAudit(params: {
  tenantId: string | null;
  ctx: {
    actorId: string;
    role: ActorRole | "PUBLIC_VISITOR";
  };
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: "ALLOWED" | "DENIED";
  details: string;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs
       (id, tenant_id, actor_id, actor_role, action, resource_type, resource_id, outcome, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        newId("aud"),
        params.tenantId,
        params.ctx.actorId,
        params.ctx.role,
        params.action,
        params.resourceType,
        params.resourceId,
        params.outcome,
        params.details,
      ]
    );
  } catch {
    // Non-blocking audit logging
  }
}

export async function recordErrorEvent(params: {
  tenantId: string | null;
  service:
    | "CLOUDFRONT_SIGNER"
    | "S3_ORIGIN_SYNC"
    | "TENANT_AUTH_GUARD"
    | "POSTGRES_POOL";
  errorCode: string;
  message: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
}): Promise<void> {
  try {
    await query(
      `INSERT INTO error_events (id, tenant_id, service, error_code, message, severity, resolved)
       VALUES ($1, $2, $3, $4, $5, $6, false)`,
      [
        newId("err"),
        params.tenantId,
        params.service,
        params.errorCode,
        params.message.slice(0, 1000),
        params.severity,
      ]
    );
  } catch {
    // Non-blocking telemetry
  }
}

function unauthenticatedResponse() {
  return NextResponse.json(
    {
      error: "UNAUTHENTICATED",
      message: "Sign in through RIV Login to access Razorbill software.",
    },
    { status: 401 }
  );
}

export async function requireAuthenticated(
  req: NextRequest
): Promise<{ ctx: AuthContext; error?: NextResponse }> {
  const ctx = await getSessionAuthContext(req);
  if (!ctx) {
    return {
      ctx: {
        actorId: "anonymous",
        actorName: "Anonymous",
        actorEmail: "",
        role: "STUDIO_TENANT_ADMIN",
        scopedTenantId: null,
      },
      error: unauthenticatedResponse(),
    };
  }
  return { ctx };
}

export async function requireInternalOps(
  req: NextRequest,
  action: string
): Promise<{ ctx: AuthContext; error?: NextResponse }> {
  const { ctx, error } = await requireAuthenticated(req);
  if (error) return { ctx, error };

  if (
    ctx.role !== "RAZORBILL_SUPER_ADMIN" &&
    ctx.role !== "RAZORBILL_OPS_MANAGER"
  ) {
    await recordAudit({
      tenantId: ctx.scopedTenantId,
      ctx,
      action,
      resourceType: "INTERNAL_OPS",
      resourceId: "ops_portal",
      outcome: "DENIED",
      details: `Blocked ${ctx.role} from accessing Razorbill internal operations endpoint (${action}).`,
    });
    return {
      ctx,
      error: NextResponse.json(
        {
          error: "FORBIDDEN_INTERNAL_SCOPE",
          message:
            "Studio tenant accounts cannot access Razorbill internal operations or business ledger endpoints.",
          actorRole: ctx.role,
        },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function requirePlatformSuperAdmin(
  req: NextRequest,
  action: string,
  targetTenantId: string | null = null
): Promise<{ ctx: AuthContext; error?: NextResponse }> {
  const { ctx, error } = await requireAuthenticated(req);
  if (error) return { ctx, error };

  if (ctx.role !== "RAZORBILL_SUPER_ADMIN") {
    await recordAudit({
      tenantId: targetTenantId ?? ctx.scopedTenantId,
      ctx,
      action,
      resourceType: "PLATFORM_CORE",
      resourceId: targetTenantId ?? "global",
      outcome: "DENIED",
      details: `Role ${ctx.role} lacks RAZORBILL_SUPER_ADMIN privilege for ${action}.`,
    });
    return {
      ctx,
      error: NextResponse.json(
        {
          error: "FORBIDDEN_SUPER_ADMIN_REQUIRED",
          message: `Action '${action}' requires Razorbill Super Admin authority.`,
          actorRole: ctx.role,
        },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function requireTenantScope(
  req: NextRequest,
  targetTenantId: string,
  action: string,
  options: { allowSuspendedRead?: boolean; requireWrite?: boolean } = {}
): Promise<{ ctx: AuthContext; error?: NextResponse }> {
  const { ctx, error } = await requireAuthenticated(req);
  if (error) return { ctx, error };

  if (ctx.role === "STUDIO_TENANT_ADMIN") {
    if (!ctx.scopedTenantId || ctx.scopedTenantId !== targetTenantId) {
      await recordAudit({
        tenantId: targetTenantId,
        ctx,
        action,
        resourceType: "TENANT_BOUNDARY",
        resourceId: targetTenantId,
        outcome: "DENIED",
        details: `Cross-tenant violation blocked: actor scoped to '${ctx.scopedTenantId}' attempted '${action}' on '${targetTenantId}'.`,
      });
      return {
        ctx,
        error: NextResponse.json(
          {
            error: "TENANT_ISOLATION_VIOLATION",
            message: `Access denied: your account is scoped to tenant '${ctx.scopedTenantId ?? "none"}' and cannot access '${targetTenantId}'.`,
            scopedTenantId: ctx.scopedTenantId,
            requestedTenantId: targetTenantId,
          },
          { status: 403 }
        ),
      };
    }
  } else if (ctx.role === "RAZORBILL_OPS_MANAGER" && options.requireWrite) {
    await recordAudit({
      tenantId: targetTenantId,
      ctx,
      action,
      resourceType: "TENANT_CORE",
      resourceId: targetTenantId,
      outcome: "DENIED",
      details: `Ops Manager attempted write action '${action}' on tenant '${targetTenantId}' without Super Admin or Tenant Admin authority.`,
    });
    return {
      ctx,
      error: NextResponse.json(
        {
          error: "FORBIDDEN_TENANT_MUTATION",
          message:
            "Ops Managers have read-only access inside Platform Core. Use a Super Admin or Studio Admin account for mutations.",
        },
        { status: 403 }
      ),
    };
  }

  const tenantRows = await query<{ id: string; status: string }>(
    `SELECT id, status FROM tenants WHERE id = $1`,
    [targetTenantId]
  );

  if (tenantRows.length === 0) {
    return {
      ctx,
      error: NextResponse.json(
        {
          error: "TENANT_NOT_FOUND",
          message: `Tenant '${targetTenantId}' does not exist.`,
        },
        { status: 404 }
      ),
    };
  }

  const tenantStatus = tenantRows[0].status;
  if (
    ctx.role === "STUDIO_TENANT_ADMIN" &&
    (tenantStatus === "SUSPENDED" || tenantStatus === "PENDING_DELETION") &&
    !options.allowSuspendedRead
  ) {
    await recordAudit({
      tenantId: targetTenantId,
      ctx,
      action,
      resourceType: "TENANT_LIFECYCLE",
      resourceId: targetTenantId,
      outcome: "DENIED",
      details: `Blocked studio access (${action}) because tenant '${targetTenantId}' is currently ${tenantStatus}.`,
    });
    return {
      ctx,
      error: NextResponse.json(
        {
          error: "TENANT_SUSPENDED",
          message: `Tenant '${targetTenantId}' is ${tenantStatus}. Studio APIs are locked.`,
          status: tenantStatus,
        },
        { status: 403 }
      ),
    };
  }

  return { ctx };
}
