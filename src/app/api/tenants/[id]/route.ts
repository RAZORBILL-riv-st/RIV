import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  recordAudit,
  requirePlatformSuperAdmin,
  requireTenantScope,
  safeErrorMessage,
  sanitizeTenantForClient,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { query, queryOne } from "@/lib/db";
import { buildIntegrationPolicyGuide } from "@/lib/storage";
import type {
  AlbumRecord,
  AuditLogRecord,
  BackupSnapshotRecord,
  TenantRecord,
  TenantUserRecord,
} from "@/lib/types";
import {
  isValidEmail,
  parseFiniteNumber,
  parseJsonBody,
  validateDomainHostname,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireTenantScope(
      req,
      id,
      "READ_TENANT_WORKSPACE",
      { allowSuspendedRead: true }
    );
    if (error) return error;

    const [tenant, users, albums, backups, audits] = await Promise.all([
      queryOne<TenantRecord>("SELECT * FROM tenants WHERE id = $1", [id]),
      query<TenantUserRecord>(
        "SELECT * FROM tenant_users WHERE tenant_id = $1 ORDER BY created_at ASC",
        [id]
      ),
      query<AlbumRecord>(
        "SELECT * FROM albums WHERE tenant_id = $1 ORDER BY created_at DESC",
        [id]
      ),
      query<BackupSnapshotRecord>(
        "SELECT * FROM backup_snapshots WHERE tenant_id = $1 ORDER BY created_at DESC",
        [id]
      ),
      query<AuditLogRecord>(
        "SELECT * FROM audit_logs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 25",
        [id]
      ),
    ]);

    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    return NextResponse.json({
      tenant: sanitizeTenantForClient(tenant),
      integrationGuide: buildIntegrationPolicyGuide(tenant),
      users,
      albums,
      backups,
      audits,
      actor: ctx,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "READ_TENANT_FAILED", message: safeErrorMessage(err, "Failed to read tenant.", "tenants/[id]:GET") },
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
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const lifecycleActions = new Set([
      "SUSPEND",
      "ACTIVATE",
      "SCHEDULE_DELETION",
      "RESTORE_ACTIVE",
      "UPDATE_QUOTA",
    ]);

    if (body.action && lifecycleActions.has(String(body.action))) {
      const { ctx, error } = await requirePlatformSuperAdmin(
        req,
        String(body.action),
        id
      );
      if (error) return error;

      let nextStatus: string | null = null;
      if (body.action === "SUSPEND") nextStatus = "SUSPENDED";
      if (body.action === "ACTIVATE" || body.action === "RESTORE_ACTIVE")
        nextStatus = "ACTIVE";
      if (body.action === "SCHEDULE_DELETION") nextStatus = "PENDING_DELETION";

      let storageQuotaGb: number | null = null;
      if (body.storageQuotaGb !== undefined && body.storageQuotaGb !== null) {
        storageQuotaGb = parseFiniteNumber(body.storageQuotaGb, {
          min: 100,
          max: 1_000_000,
          integer: true,
        });
        if (storageQuotaGb === null) {
          return NextResponse.json(
            { error: "VALIDATION_ERROR", message: "Storage quota must be an integer between 100 and 1,000,000 GB." },
            { status: 400 }
          );
        }
      }

      let bandwidthQuotaTb: number | null = null;
      if (body.bandwidthQuotaTb !== undefined && body.bandwidthQuotaTb !== null) {
        bandwidthQuotaTb = parseFiniteNumber(body.bandwidthQuotaTb, {
          min: 1,
          max: 100_000,
        });
        if (bandwidthQuotaTb === null) {
          return NextResponse.json(
            { error: "VALIDATION_ERROR", message: "Bandwidth quota must be between 1 and 100,000 TB." },
            { status: 400 }
          );
        }
      }

      const [updated] = await query<TenantRecord>(
        `UPDATE tenants SET
          status = COALESCE($2, status),
          storage_quota_gb = COALESCE($3, storage_quota_gb),
          bandwidth_quota_tb = COALESCE($4, bandwidth_quota_tb),
          updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
        [id, nextStatus, storageQuotaGb, bandwidthQuotaTb]
      );

      if (!updated) {
        return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
      }

      await recordAudit({
        tenantId: id,
        ctx,
        action: String(body.action),
        resourceType: "TENANT",
        resourceId: id,
        outcome: "ALLOWED",
        details: `Executed lifecycle/quota mutation '${String(body.action)}' on ${updated.studio_name} (status=${updated.status}, quota=${updated.storage_quota_gb}GB).`,
      });

      return NextResponse.json({ tenant: sanitizeTenantForClient(updated) });
    }

    const { ctx, error } = await requireTenantScope(
      req,
      id,
      "UPDATE_TENANT_BRANDING",
      { requireWrite: true }
    );
    if (error) return error;

    let nextDomain: string | null = null;
    if (body.customDomain !== undefined) {
      const validDomain = validateDomainHostname(body.customDomain);
      if (!validDomain) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Custom domain must be a valid hostname (e.g. galleries.studio.com)." },
          { status: 400 }
        );
      }
      nextDomain = validDomain;
    }

    let nextTheme: string | null = null;
    if (body.brandThemeRef !== undefined) {
      const theme = String(body.brandThemeRef).trim().slice(0, 80);
      if (!theme) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Brand theme reference cannot be empty." },
          { status: 400 }
        );
      }
      nextTheme = theme;
    }

    let nextEmail: string | null = null;
    if (body.primaryContactEmail !== undefined) {
      const email = String(body.primaryContactEmail).trim().toLowerCase().slice(0, 254);
      if (!isValidEmail(email)) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Primary contact email is invalid." },
          { status: 400 }
        );
      }
      nextEmail = email;
    }

    const [updated] = await query<TenantRecord>(
      `UPDATE tenants SET
        custom_domain = COALESCE($2, custom_domain),
        brand_theme_ref = COALESCE($3, brand_theme_ref),
        primary_contact_email = COALESCE($4, primary_contact_email),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [id, nextDomain, nextTheme, nextEmail]
    );

    if (!updated) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    await recordAudit({
      tenantId: id,
      ctx,
      action: "UPDATE_TENANT_BRANDING",
      resourceType: "TENANT",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated custom branding/domain metadata for tenant ${id}.`,
    });

    return NextResponse.json({ tenant: sanitizeTenantForClient(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: "UPDATE_TENANT_FAILED", message: safeErrorMessage(err, "Failed to update tenant.", "tenants/[id]:PATCH") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requirePlatformSuperAdmin(
      req,
      "DELETE_TENANT",
      id
    );
    if (error) return error;

    const permanent = req.nextUrl.searchParams.get("permanent") === "true";
    const existing = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );

    if (!existing) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    if (permanent && existing.status === "PENDING_DELETION") {
      await query("DELETE FROM tenants WHERE id = $1", [id]);
      await recordAudit({
        tenantId: null,
        ctx,
        action: "PERMANENT_PURGE_TENANT",
        resourceType: "TENANT",
        resourceId: id,
        outcome: "ALLOWED",
        details: `Permanently purged tenant record '${existing.studio_name}' (${id}).`,
      });
      return NextResponse.json({ purged: true, id });
    }

    const [updated] = await query<TenantRecord>(
      `UPDATE tenants SET status = 'PENDING_DELETION', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );

    await recordAudit({
      tenantId: id,
      ctx,
      action: "SCHEDULE_TENANT_DELETION",
      resourceType: "TENANT",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Placed '${existing.studio_name}' into PENDING_DELETION quarantine.`,
    });

    return NextResponse.json({ tenant: sanitizeTenantForClient(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: "DELETE_TENANT_FAILED", message: safeErrorMessage(err, "Failed to delete tenant.", "tenants/[id]:DELETE") },
      { status: 500 }
    );
  }
}
