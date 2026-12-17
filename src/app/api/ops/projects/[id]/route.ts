import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  recordAudit,
  requireInternalOps,
  requirePlatformSuperAdmin,
  safeErrorMessage,
  sanitizeTenantForClient,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { generateOpaqueToken } from "@/lib/crypto";
import { newId, query, queryOne, withTransaction } from "@/lib/db";
import type {
  LeadRecord,
  ProjectMilestone,
  ProjectRecord,
  ProjectStage,
  TenantRecord,
} from "@/lib/types";
import { isValidEnum, parseFiniteNumber, parseJsonBody } from "@/lib/validation";

const STAGE_ORDER: ProjectStage[] = [
  "PROPOSAL_GENERATION",
  "CUSTOM_SCOPING",
  "INITIAL_PAYMENT",
  "BRAND_ASSET_COLLECTION",
  "INFRA_CONFIGURATION",
  "CLIENT_SIGN_OFF",
  "LAUNCHED",
];

function slugifyStudio(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
}

function extractSafeHostname(urlStr: string | undefined | null, fallback: string): string {
  if (!urlStr) return fallback;
  try {
    return new URL(urlStr).hostname || fallback;
  } catch {
    return fallback;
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

    if (body.action === "PROVISION_TENANT") {
      const { ctx, error } = await requirePlatformSuperAdmin(
        req,
        "PROVISION_TENANT_FROM_PROJECT"
      );
      if (error) return error;

      const project = await queryOne<ProjectRecord>(
        "SELECT * FROM projects WHERE id = $1",
        [id]
      );
      if (!project) {
        return NextResponse.json(
          { error: "PROJECT_NOT_FOUND", message: "Project not found." },
          { status: 404 }
        );
      }

      if (project.tenant_id) {
        return NextResponse.json(
          {
            error: "TENANT_ALREADY_PROVISIONED",
            message: `Project is already linked to tenant ${project.tenant_id}.`,
          },
          { status: 409 }
        );
      }

      const lead = project.lead_id
        ? await queryOne<LeadRecord>("SELECT * FROM leads WHERE id = $1", [
            project.lead_id,
          ])
        : null;

      const baseSlug = slugifyStudio(project.studio_name) || "studio";
      const suffix = generateOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4);
      const slug = `${baseSlug}-${suffix}`;
      const tenantId = `ten_${slug.replace(/-/g, "_")}`;
      const externalId = `rb_ext_${generateOpaqueToken(12)}`;
      const customDomain = extractSafeHostname(
        lead?.current_website_url,
        `galleries.${baseSlug}.studio`
      );
      const ownerEmail = lead?.contact_email || `owner@${baseSlug}.studio`;
      const ownerName = lead?.contact_name || `${project.studio_name} Owner`;

      const { tenant, updatedProject } = await withTransaction(async (client) => {
        const lockedProject = await client.query<ProjectRecord>(
          "SELECT * FROM projects WHERE id = $1 FOR UPDATE",
          [id]
        );
        const currentPrj = lockedProject.rows[0];
        if (!currentPrj) {
          throw new Error("PROJECT_NOT_FOUND");
        }
        if (currentPrj.tenant_id) {
          throw new Error("TENANT_ALREADY_PROVISIONED");
        }

        const tenantRes = await client.query<TenantRecord>(
          `INSERT INTO tenants (
            id, slug, studio_name, custom_domain, storage_provider, storage_auth_mode,
            storage_region, storage_external_id, storage_connection_status,
            s3_bucket_name, s3_prefix, brand_theme_ref, primary_contact_email,
            storage_quota_gb, storage_used_gb, bandwidth_quota_tb, bandwidth_used_tb,
            status, billing_tier, billing_cycle, monthly_retainer_usd
          ) VALUES (
            $1,$2,$3,$4,'AWS_S3','ACCESS_KEYS','us-east-1',$5,'UNCONFIGURED',
            '',$6,'studio-monolith-v1',$7,$8,0,10.0,0,'PROVISIONING','CUSTOM_ENTERPRISE','ANNUAL',0
          )
          RETURNING *`,
          [
            tenantId,
            slug,
            currentPrj.studio_name,
            customDomain,
            externalId,
            `tenants/${slug}/`,
            ownerEmail,
            Math.max(500, Math.round(Number(lead?.estimated_storage_tb ?? 2) * 1000)),
          ]
        );

        await client.query(
          `INSERT INTO tenant_users (id, tenant_id, full_name, email, role, permissions, status)
           VALUES ($1,$2,$3,$4,'STUDIO_OWNER','{"can_upload":true,"can_publish_albums":true,"can_manage_billing":true,"can_invite_clients":true,"can_download_originals":true}','ACTIVE')
           ON CONFLICT DO NOTHING`,
          [newId("tusr"), tenantId, ownerName, ownerEmail]
        );

        const updatedMilestones = (currentPrj.milestones || []).map((m) =>
          m.key === "INFRA_CONFIGURATION" ? { ...m, completed: true } : m
        );

        const prjRes = await client.query<ProjectRecord>(
          `UPDATE projects SET
            tenant_id = $2,
            infra_configured = true,
            current_stage = 'CLIENT_SIGN_OFF',
            milestones = $3::jsonb,
            updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
          [id, tenantId, JSON.stringify(updatedMilestones)]
        );

        return { tenant: tenantRes.rows[0], updatedProject: prjRes.rows[0] };
      });

      await recordAudit({
        tenantId,
        ctx,
        action: "PROVISION_TENANT_FROM_PROJECT",
        resourceType: "TENANT",
        resourceId: tenantId,
        outcome: "ALLOWED",
        details: `Created studio tenant ID '${tenantId}' (externalId=${externalId}) from project ${id}. Ready for AWS S3 or Cloudflare R2 connection.`,
      });

      return NextResponse.json({
        project: updatedProject,
        tenant: sanitizeTenantForClient(tenant),
      });
    }

    const { ctx, error } = await requireInternalOps(req, "UPDATE_PROJECT_STAGE");
    if (error) return error;

    const existing = await queryOne<ProjectRecord>(
      "SELECT * FROM projects WHERE id = $1",
      [id]
    );
    if (!existing) {
      return NextResponse.json(
        { error: "PROJECT_NOT_FOUND", message: "Project not found." },
        { status: 404 }
      );
    }

    let nextStage: ProjectStage = existing.current_stage;
    if (body.currentStage !== undefined) {
      if (!isValidEnum(body.currentStage, STAGE_ORDER)) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid project delivery stage." },
          { status: 400 }
        );
      }
      nextStage = body.currentStage;
    }

    let contractValueUsd: number | null = null;
    if (body.contractValueUsd !== undefined) {
      contractValueUsd = parseFiniteNumber(body.contractValueUsd, { min: 0, max: 100_000_000 });
      if (contractValueUsd === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid contract value." },
          { status: 400 }
        );
      }
    }

    let estimatedExpensesUsd: number | null = null;
    if (body.estimatedExpensesUsd !== undefined) {
      estimatedExpensesUsd = parseFiniteNumber(body.estimatedExpensesUsd, { min: 0, max: 100_000_000 });
      if (estimatedExpensesUsd === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid estimated expenses." },
          { status: 400 }
        );
      }
    }

    let partnerSplitPct: number | null = null;
    if (body.partnerSplitPct !== undefined) {
      partnerSplitPct = parseFiniteNumber(body.partnerSplitPct, { min: 0, max: 100 });
      if (partnerSplitPct === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Partner split must be between 0 and 100." },
          { status: 400 }
        );
      }
    }

    const stageIdx = STAGE_ORDER.indexOf(nextStage);

    const updatedMilestones: ProjectMilestone[] = (existing.milestones || []).map((m) => {
      const idx = STAGE_ORDER.indexOf(m.key);
      if (stageIdx >= 0 && idx >= 0) {
        return {
          ...m,
          completed: idx < stageIdx || nextStage === "LAUNCHED",
        };
      }
      return m;
    });

    const depositPaid =
      body.depositPaid !== undefined
        ? Boolean(body.depositPaid)
        : stageIdx > STAGE_ORDER.indexOf("INITIAL_PAYMENT") || existing.deposit_paid;

    const brandAssetsReceived =
      body.brandAssetsReceived !== undefined
        ? Boolean(body.brandAssetsReceived)
        : stageIdx > STAGE_ORDER.indexOf("BRAND_ASSET_COLLECTION") ||
          existing.brand_assets_received;

    const infraConfigured =
      body.infraConfigured !== undefined
        ? Boolean(body.infraConfigured)
        : stageIdx > STAGE_ORDER.indexOf("INFRA_CONFIGURATION") ||
          existing.infra_configured;

    const clientSignedOff =
      body.clientSignedOff !== undefined
        ? Boolean(body.clientSignedOff)
        : nextStage === "LAUNCHED" || existing.client_signed_off;

    const [updated] = await query(
      `UPDATE projects SET
        current_stage = $2,
        scope_summary = COALESCE($3, scope_summary),
        contract_value_usd = COALESCE($4, contract_value_usd),
        estimated_expenses_usd = COALESCE($5, estimated_expenses_usd),
        partner_split_pct = COALESCE($6, partner_split_pct),
        deposit_paid = $7,
        brand_assets_received = $8,
        infra_configured = $9,
        client_signed_off = $10,
        milestones = $11::jsonb,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [
        id,
        nextStage,
        body.scopeSummary !== undefined
          ? String(body.scopeSummary).trim().slice(0, 2000)
          : null,
        contractValueUsd,
        estimatedExpensesUsd,
        partnerSplitPct,
        depositPaid,
        brandAssetsReceived,
        infraConfigured,
        clientSignedOff,
        JSON.stringify(updatedMilestones),
      ]
    );

    await recordAudit({
      tenantId: existing.tenant_id,
      ctx,
      action: "UPDATE_PROJECT_STAGE",
      resourceType: "PROJECT",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated ${existing.studio_name} delivery pipeline to stage ${nextStage}.`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "TENANT_ALREADY_PROVISIONED") {
      return NextResponse.json(
        { error: "TENANT_ALREADY_PROVISIONED", message: "Project already has a provisioned tenant." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "UPDATE_PROJECT_FAILED", message: safeErrorMessage(err, "Failed to update project.", "ops/projects/[id]") },
      { status: 500 }
    );
  }
}
