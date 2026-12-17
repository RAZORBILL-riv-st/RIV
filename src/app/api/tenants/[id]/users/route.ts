import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireTenantScope, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne } from "@/lib/db";
import type { TenantUserPermissions, TenantUserRecord } from "@/lib/types";
import { isValidEmail, isValidEnum, parseJsonBody } from "@/lib/validation";

const VALID_ROLES: readonly TenantUserRecord["role"][] = [
  "STUDIO_OWNER",
  "STUDIO_PRODUCER",
  "RETOUCHER",
  "CLIENT_CONCIERGE",
];

const VALID_USER_STATUSES: readonly TenantUserRecord["status"][] = [
  "ACTIVE",
  "INVITED",
  "REVOKED",
];

const PERMISSION_KEYS: readonly (keyof TenantUserPermissions)[] = [
  "can_upload",
  "can_publish_albums",
  "can_manage_billing",
  "can_invite_clients",
  "can_download_originals",
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireTenantScope(
      req,
      id,
      "ADD_TENANT_USER",
      { requireWrite: true }
    );
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const fullName = String(body.fullName ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().toLowerCase().slice(0, 254);
    const role = body.role ?? "STUDIO_PRODUCER";

    if (!fullName || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Full name and valid email are required." },
        { status: 400 }
      );
    }
    if (!isValidEnum(role, VALID_ROLES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid studio user role." },
        { status: 400 }
      );
    }

    const existing = await queryOne<{ id: string }>(
      "SELECT id FROM tenant_users WHERE tenant_id = $1 AND LOWER(email) = $2",
      [id, email]
    );
    if (existing) {
      return NextResponse.json(
        { error: "EMAIL_IN_USE", message: "This email is already assigned inside this studio tenant." },
        { status: 409 }
      );
    }

    const defaultPermissions: TenantUserPermissions = {
      can_upload: role !== "CLIENT_CONCIERGE",
      can_publish_albums: role !== "RETOUCHER",
      can_manage_billing: role === "STUDIO_OWNER",
      can_invite_clients: role !== "RETOUCHER",
      can_download_originals: role !== "CLIENT_CONCIERGE",
    };

    const userId = newId("tusr");
    const [user] = await query<TenantUserRecord>(
      `INSERT INTO tenant_users (id, tenant_id, full_name, email, role, permissions, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,'ACTIVE')
       RETURNING *`,
      [userId, id, fullName, email, role, JSON.stringify(defaultPermissions)]
    );

    await recordAudit({
      tenantId: id,
      ctx,
      action: "CREATE_TENANT_USER",
      resourceType: "TENANT_USER",
      resourceId: userId,
      outcome: "ALLOWED",
      details: `Provisioned scoped user ${email} (${role}) inside tenant ${id}.`,
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "CREATE_TENANT_USER_FAILED", message: safeErrorMessage(err, "Failed to create tenant user.", "tenants/[id]/users:POST") },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireTenantScope(
      req,
      id,
      "UPDATE_USER_PERMISSIONS",
      { requireWrite: true }
    );
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const userId = String(body.userId ?? "").trim();
    if (!userId) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "userId is required." },
        { status: 400 }
      );
    }

    const existing = await queryOne<TenantUserRecord>(
      "SELECT * FROM tenant_users WHERE id = $1 AND tenant_id = $2",
      [userId, id]
    );
    if (!existing) {
      return NextResponse.json(
        { error: "USER_NOT_FOUND_IN_TENANT", message: "User not found in tenant." },
        { status: 404 }
      );
    }

    if (body.status !== undefined && !isValidEnum(body.status, VALID_USER_STATUSES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid tenant user status." },
        { status: 400 }
      );
    }

    const mergedPermissions: TenantUserPermissions = { ...existing.permissions };
    if (body.permissions !== undefined) {
      if (!body.permissions || typeof body.permissions !== "object" || Array.isArray(body.permissions)) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Permissions must be a JSON object." },
          { status: 400 }
        );
      }
      const permInput = body.permissions as Record<string, unknown>;
      for (const key of PERMISSION_KEYS) {
        if (key in permInput) {
          if (typeof permInput[key] !== "boolean") {
            return NextResponse.json(
              { error: "VALIDATION_ERROR", message: `Permission '${key}' must be a boolean.` },
              { status: 400 }
            );
          }
          mergedPermissions[key] = permInput[key] as boolean;
        }
      }
    }

    const [updated] = await query<TenantUserRecord>(
      `UPDATE tenant_users SET
        permissions = $3::jsonb,
        status = COALESCE($4, status)
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [userId, id, JSON.stringify(mergedPermissions), body.status ?? null]
    );

    await recordAudit({
      tenantId: id,
      ctx,
      action: "UPDATE_TENANT_PERMISSIONS",
      resourceType: "TENANT_USER",
      resourceId: userId,
      outcome: "ALLOWED",
      details: `Updated RBAC permissions for ${existing.email} inside tenant ${id}.`,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return NextResponse.json(
      { error: "UPDATE_TENANT_USER_FAILED", message: safeErrorMessage(err, "Failed to update tenant user.", "tenants/[id]/users:PATCH") },
      { status: 500 }
    );
  }
}

