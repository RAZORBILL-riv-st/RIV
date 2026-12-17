import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  checkSameOrigin,
  createSessionForUser,
  recordAudit,
  safeErrorMessage,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { generateOpaqueToken } from "@/lib/crypto";
import { isDatabaseConfigured, newId, queryOne, withTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import type { ActorRole } from "@/lib/types";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  parseJsonBody,
} from "@/lib/validation";

function slugifyStudio(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
}

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    const clientIp = getClientIp(req);
    const limit = checkRateLimit(`auth-register:${clientIp}`, 12, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMIT_EXCEEDED", message: "Too many registration attempts." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase().slice(0, 254);
    const password = String(body.password ?? "");
    const studioName = String(body.studioName ?? "").trim().slice(0, 140);

    if (!fullName || !isValidEmail(email) || password.length < 8 || password.length > 128) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message: "Full name, valid work email, and a password between 8 and 128 characters are required.",
        },
        { status: 400 }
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
            "auth/register:db"
          ),
        },
        { status: 503 }
      );
    }

    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM app_users WHERE LOWER(email) = $1",
      [email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "EMAIL_IN_USE", message: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await withTransaction(async (client) => {
      // Serialize initial super-admin bootstrap so concurrent requests cannot race
      await client.query("SELECT pg_advisory_xact_lock(94827101)");

      const dupCheck = await client.query<{ id: string }>(
        "SELECT id FROM app_users WHERE LOWER(email) = $1",
        [email]
      );
      if (dupCheck.rows.length > 0) {
        throw new Error("EMAIL_IN_USE");
      }

      const countRes = await client.query<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM app_users"
      );
      const isFirstUser = Number(countRes.rows[0]?.cnt ?? "0") === 0;

      if (isFirstUser) {
        const userId = newId("usr");
        await client.query(
          `INSERT INTO app_users (id, email, full_name, password_hash, role, tenant_id, status)
           VALUES ($1, $2, $3, $4, 'RAZORBILL_SUPER_ADMIN', NULL, 'ACTIVE')`,
          [userId, email, fullName, passwordHash]
        );
        return {
          userId,
          role: "RAZORBILL_SUPER_ADMIN" as ActorRole,
          tenantId: null as string | null,
        };
      }

      if (!studioName) {
        throw new Error("STUDIO_NAME_REQUIRED");
      }

      const baseSlug = slugifyStudio(studioName) || "studio";
      const suffix = generateOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4);
      const slug = `${baseSlug}-${suffix}`;
      const tenantId = `ten_${slug.replace(/-/g, "_")}`;
      const externalId = `rb_ext_${generateOpaqueToken(12)}`;
      const customDomain = `galleries.${baseSlug}.studio`;

      await client.query(
        `INSERT INTO tenants (
          id, slug, studio_name, custom_domain, storage_provider, storage_auth_mode,
          storage_region, storage_external_id, storage_connection_status,
          s3_bucket_name, s3_prefix, primary_contact_email, status
        ) VALUES ($1,$2,$3,$4,'AWS_S3','ACCESS_KEYS','us-east-1',$5,'UNCONFIGURED','',$6,$7,'PROVISIONING')`,
        [
          tenantId,
          slug,
          studioName,
          customDomain,
          externalId,
          `tenants/${slug}/`,
          email,
        ]
      );

      await client.query(
        `INSERT INTO tenant_users (id, tenant_id, full_name, email, role, permissions, status)
         VALUES ($1,$2,$3,$4,'STUDIO_OWNER','{"can_upload":true,"can_publish_albums":true,"can_manage_billing":true,"can_invite_clients":true,"can_download_originals":true}','ACTIVE')`,
        [newId("tusr"), tenantId, fullName, email]
      );

      const userId = newId("usr");
      await client.query(
        `INSERT INTO app_users (id, email, full_name, password_hash, role, tenant_id, status)
         VALUES ($1, $2, $3, $4, 'STUDIO_TENANT_ADMIN', $5, 'ACTIVE')`,
        [userId, email, fullName, passwordHash, tenantId]
      );

      return {
        userId,
        role: "STUDIO_TENANT_ADMIN" as ActorRole,
        tenantId,
      };
    });

    const { rawToken, expiresAt } = await createSessionForUser(created.userId, req);

    await recordAudit({
      tenantId: created.tenantId,
      ctx: {
        actorId: created.userId,
        role: created.role,
      },
      action: created.role === "RAZORBILL_SUPER_ADMIN" ? "BOOTSTRAP_SUPER_ADMIN" : "REGISTER_STUDIO_ACCOUNT",
      resourceType: "USER",
      resourceId: created.userId,
      outcome: "ALLOWED",
      details:
        created.role === "RAZORBILL_SUPER_ADMIN"
          ? `Initialized primary Razorbill Super Admin account (${email}).`
          : `Registered studio account '${studioName}' (${created.tenantId}).`,
    });

    const res = NextResponse.json(
      {
        user: {
          actorId: created.userId,
          actorName: fullName,
          actorEmail: email,
          role: created.role,
          scopedTenantId: created.tenantId,
        },
      },
      { status: 201 }
    );
    attachSessionCookie(res, rawToken, expiresAt, req);
    return res;
  } catch (err) {
    if (err instanceof Error && err.message === "STUDIO_NAME_REQUIRED") {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Studio name is required." },
        { status: 400 }
      );
    }
    if (err instanceof Error && err.message === "EMAIL_IN_USE") {
      return NextResponse.json(
        { error: "EMAIL_IN_USE", message: "An account with this email already exists." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      {
        error: "REGISTER_FAILED",
        message: safeErrorMessage(err, "Registration failed.", "auth/register"),
      },
      { status: 500 }
    );
  }
}
