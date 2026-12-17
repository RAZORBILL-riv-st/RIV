import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  recordAudit,
  requireAuthenticated,
  requirePlatformSuperAdmin,
  safeErrorMessage,
  sanitizeTenantForClient,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { encryptSecret, generateOpaqueToken } from "@/lib/crypto";
import { newId, query, withTransaction } from "@/lib/db";
import { normalizePrefix } from "@/lib/storage";
import type { StorageAuthMode, StorageProvider, TenantRecord } from "@/lib/types";
import {
  hasPathTraversal,
  isValidEmail,
  isValidEnum,
  parseFiniteNumber,
  parseJsonBody,
  validateBucketName,
  validateDomainHostname,
  validateIamRoleArn,
  validateR2EndpointUrl,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const VALID_BILLING_CYCLES = ["ANNUAL", "QUARTERLY", "MILESTONE"] as const;

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const { ctx, error } = await requireAuthenticated(req);
    if (error) return error;

    let tenants: TenantRecord[];
    if (ctx.role === "STUDIO_TENANT_ADMIN") {
      tenants = await query<TenantRecord>(
        "SELECT * FROM tenants WHERE id = $1 ORDER BY studio_name ASC",
        [ctx.scopedTenantId]
      );
    } else {
      tenants = await query<TenantRecord>(
        "SELECT * FROM tenants ORDER BY created_at DESC"
      );
    }

    return NextResponse.json({
      tenants: tenants.map(sanitizeTenantForClient),
      actor: ctx,
      isolationScope:
        ctx.role === "STUDIO_TENANT_ADMIN"
          ? `STRICT_SINGLE_TENANT (${ctx.scopedTenantId})`
          : "RAZORBILL_GLOBAL_CORE",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "LIST_TENANTS_FAILED",
        message: safeErrorMessage(err, "Failed to list tenants.", "tenants:GET"),
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { ctx, error } = await requirePlatformSuperAdmin(req, "PROVISION_TENANT");
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const studioName = String(body.studioName ?? "").trim().slice(0, 140);
    const primaryContactEmail = String(body.primaryContactEmail ?? "").trim().toLowerCase().slice(0, 254);

    if (!studioName || !isValidEmail(primaryContactEmail)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Studio name and a valid primary owner email are required." },
        { status: 400 }
      );
    }

    const baseSlug = (String(body.slug ?? studioName) || studioName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);

    const suffix = generateOpaqueToken(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4);
    const slug = `${baseSlug || "studio"}-${suffix}`;
    const tenantId = `ten_${slug.replace(/-/g, "_")}`;
    const externalId = `rb_ext_${generateOpaqueToken(12)}`;

    const rawCustomDomain = String(body.customDomain ?? "").trim();
    const customDomain = rawCustomDomain
      ? validateDomainHostname(rawCustomDomain)
      : `galleries.${baseSlug || "studio"}.studio`;
    if (customDomain === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Custom domain must be a valid hostname (e.g. galleries.studio.com)." },
        { status: 400 }
      );
    }

    const storageProvider: StorageProvider =
      body.storageProvider === "CLOUDFLARE_R2" ? "CLOUDFLARE_R2" : "AWS_S3";
    const storageAuthMode: StorageAuthMode =
      storageProvider === "AWS_S3" && body.storageAuthMode === "IAM_ROLE_ARN"
        ? "IAM_ROLE_ARN"
        : "ACCESS_KEYS";

    const rawBucket = String(body.s3BucketName ?? "").trim();
    let s3BucketName = "";
    if (rawBucket) {
      const validBucket = validateBucketName(rawBucket);
      if (!validBucket) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid bucket name format." },
          { status: 400 }
        );
      }
      s3BucketName = validBucket;
    }

    const rawPrefix = String(body.s3Prefix ?? `tenants/${slug}/`);
    if (hasPathTraversal(rawPrefix)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Storage prefix contains invalid path segments." },
        { status: 400 }
      );
    }
    const s3Prefix = normalizePrefix(rawPrefix);

    const storageRegion =
      String(
        body.storageRegion ?? (storageProvider === "CLOUDFLARE_R2" ? "auto" : "us-east-1")
      ).trim().slice(0, 64) || (storageProvider === "CLOUDFLARE_R2" ? "auto" : "us-east-1");

    let storageEndpoint = "";
    if (storageProvider === "CLOUDFLARE_R2" && String(body.storageEndpoint ?? "").trim()) {
      const validEndpoint = validateR2EndpointUrl(body.storageEndpoint);
      if (!validEndpoint) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Cloudflare R2 endpoint must be a valid public HTTPS URL." },
          { status: 400 }
        );
      }
      storageEndpoint = validEndpoint;
    }

    let storageRoleArn = "";
    if (storageAuthMode === "IAM_ROLE_ARN" && String(body.storageRoleArn ?? "").trim()) {
      const validArn = validateIamRoleArn(body.storageRoleArn);
      if (!validArn) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid AWS IAM Role ARN format." },
          { status: 400 }
        );
      }
      storageRoleArn = validArn;
    }

    const rawAccessKey = String(body.accessKeyId ?? "").trim();
    const rawSecretKey = String(body.secretAccessKey ?? "").trim();
    if ((rawAccessKey && !rawSecretKey) || (!rawAccessKey && rawSecretKey)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Provide both Access Key ID and Secret Access Key together." },
        { status: 400 }
      );
    }

    const rawCloudfrontDomain = String(body.cloudfrontDomain ?? "").trim();
    const cloudfrontDomain = rawCloudfrontDomain
      ? validateDomainHostname(rawCloudfrontDomain)
      : "";
    if (cloudfrontDomain === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "CloudFront domain must be a valid hostname." },
        { status: 400 }
      );
    }

    const billingCycle = body.billingCycle ?? "ANNUAL";
    if (!isValidEnum(billingCycle, VALID_BILLING_CYCLES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid billing cycle." },
        { status: 400 }
      );
    }

    const storageQuotaGb =
      body.storageQuotaGb !== undefined
        ? parseFiniteNumber(body.storageQuotaGb, { min: 100, max: 1_000_000, integer: true })
        : 2000;
    const bandwidthQuotaTb =
      body.bandwidthQuotaTb !== undefined
        ? parseFiniteNumber(body.bandwidthQuotaTb, { min: 1, max: 100_000 })
        : 5;
    const monthlyRetainerUsd =
      body.monthlyRetainerUsd !== undefined
        ? parseFiniteNumber(body.monthlyRetainerUsd, { min: 0, max: 10_000_000 })
        : 0;

    if (storageQuotaGb === null || bandwidthQuotaTb === null || monthlyRetainerUsd === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Quota and retainer fields must be valid positive numbers." },
        { status: 400 }
      );
    }

    const tenant = await withTransaction(async (client) => {
      const res = await client.query<TenantRecord>(
        `INSERT INTO tenants (
          id, slug, studio_name, custom_domain,
          storage_provider, storage_auth_mode, storage_region, storage_endpoint,
          storage_external_id, storage_role_arn, storage_access_key_enc, storage_secret_key_enc,
          storage_connection_status, s3_bucket_name, s3_prefix,
          cloudfront_domain, cloudfront_key_pair_id, brand_theme_ref,
          primary_contact_email, storage_quota_gb, storage_used_gb,
          bandwidth_quota_tb, bandwidth_used_tb, status, billing_tier,
          billing_cycle, monthly_retainer_usd
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'UNCONFIGURED',$13,$14,$15,'',$16,$17,$18,0,$19,0,$20,$21,$22,$23
        )
        RETURNING *`,
        [
          tenantId,
          slug,
          studioName,
          customDomain,
          storageProvider,
          storageAuthMode,
          storageRegion,
          storageEndpoint,
          externalId,
          storageRoleArn,
          rawAccessKey ? encryptSecret(rawAccessKey) : "",
          rawSecretKey ? encryptSecret(rawSecretKey) : "",
          s3BucketName,
          s3Prefix,
          cloudfrontDomain,
          String(body.brandThemeRef ?? "studio-monolith-v1").trim().slice(0, 80),
          primaryContactEmail,
          storageQuotaGb,
          bandwidthQuotaTb,
          s3BucketName ? "ACTIVE" : "PROVISIONING",
          String(body.billingTier ?? "CUSTOM_ENTERPRISE").trim().slice(0, 64),
          billingCycle,
          monthlyRetainerUsd,
        ]
      );

      await client.query(
        `INSERT INTO tenant_users (id, tenant_id, full_name, email, role, permissions, status)
         VALUES ($1,$2,$3,$4,'STUDIO_OWNER','{"can_upload":true,"can_publish_albums":true,"can_manage_billing":true,"can_invite_clients":true,"can_download_originals":true}','ACTIVE')`,
        [newId("tusr"), tenantId, `${studioName} Owner`, primaryContactEmail]
      );

      return res.rows[0];
    });

    await recordAudit({
      tenantId,
      ctx,
      action: "PROVISION_TENANT",
      resourceType: "TENANT",
      resourceId: tenantId,
      outcome: "ALLOWED",
      details: `Created studio tenant ID '${tenantId}' (${storageProvider}, externalId=${externalId}).`,
    });

    return NextResponse.json(
      { tenant: sanitizeTenantForClient(tenant) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "PROVISION_TENANT_FAILED",
        message: safeErrorMessage(err, "Failed to provision tenant.", "tenants:POST"),
      },
      { status: 500 }
    );
  }
}
