import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  recordAudit,
  recordErrorEvent,
  requireTenantScope,
  safeErrorMessage,
  sanitizeTenantForClient,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { encryptSecret, generateOpaqueToken } from "@/lib/crypto";
import { query, queryOne } from "@/lib/db";
import {
  buildIntegrationPolicyGuide,
  listAndMeasureTenantBucket,
  normalizePrefix,
  testTenantStorageConnection,
} from "@/lib/storage";
import type { StorageAuthMode, StorageProvider, TenantRecord } from "@/lib/types";
import {
  hasPathTraversal,
  parseJsonBody,
  validateBucketName,
  validateDomainHostname,
  validateIamRoleArn,
  validateR2EndpointUrl,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDatabaseReady();
    const { id } = await context.params;
    const { error } = await requireTenantScope(req, id, "READ_STORAGE_CONFIG", {
      allowSuspendedRead: true,
    });
    if (error) return error;

    const tenant = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );
    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    return NextResponse.json({
      tenant: sanitizeTenantForClient(tenant),
      integrationGuide: buildIntegrationPolicyGuide(tenant),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "READ_STORAGE_FAILED",
        message: safeErrorMessage(err, "Failed to load storage config.", "tenants/[id]/storage:GET"),
      },
      { status: 500 }
    );
  }
}

export async function PUT(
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
      "UPDATE_STORAGE_CONFIG",
      { requireWrite: true }
    );
    if (error) return error;

    const existing = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );
    if (!existing) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const provider: StorageProvider =
      body.storageProvider === "CLOUDFLARE_R2" ? "CLOUDFLARE_R2" : "AWS_S3";
    const authMode: StorageAuthMode =
      provider === "AWS_S3" && body.storageAuthMode === "IAM_ROLE_ARN"
        ? "IAM_ROLE_ARN"
        : "ACCESS_KEYS";

    const rawBucket = String(body.s3BucketName ?? existing.s3_bucket_name).trim();
    const bucket = validateBucketName(rawBucket);
    if (!bucket) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Valid S3/R2 bucket name is required (3-63 lowercase chars, digits, dots, or hyphens)." },
        { status: 400 }
      );
    }

    const rawPrefix = String(body.s3Prefix ?? existing.s3_prefix ?? `tenants/${existing.slug}/`);
    if (hasPathTraversal(rawPrefix)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Storage prefix contains invalid path segments." },
        { status: 400 }
      );
    }
    const prefix = normalizePrefix(rawPrefix);

    const region =
      String(
        body.storageRegion ??
          (provider === "CLOUDFLARE_R2" ? "auto" : existing.storage_region || "us-east-1")
      ).trim().slice(0, 64) || (provider === "CLOUDFLARE_R2" ? "auto" : "us-east-1");

    let endpoint = "";
    if (provider === "CLOUDFLARE_R2") {
      const candidateEndpoint = String(
        body.storageEndpoint ?? existing.storage_endpoint ?? ""
      ).trim();
      const validEndpoint = validateR2EndpointUrl(candidateEndpoint);
      if (!validEndpoint) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message:
              "Valid public HTTPS Cloudflare R2 endpoint URL (https://<account_id>.r2.cloudflarestorage.com) is required.",
          },
          { status: 400 }
        );
      }
      endpoint = validEndpoint;
    }

    let roleArn = "";
    if (authMode === "IAM_ROLE_ARN") {
      const candidateArn = String(
        body.storageRoleArn ?? existing.storage_role_arn ?? ""
      ).trim();
      const validArn = validateIamRoleArn(candidateArn);
      if (!validArn) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message: "Valid AWS IAM Role ARN (arn:aws:iam::<account>:role/<name>) is required.",
          },
          { status: 400 }
        );
      }
      roleArn = validArn;
    }

    const rawCdn = String(
      body.cloudfrontDomain ?? existing.cloudfront_domain ?? ""
    ).trim();
    const customCdn = rawCdn ? validateDomainHostname(rawCdn) : "";
    if (customCdn === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Edge/Custom CDN domain must be a valid hostname." },
        { status: 400 }
      );
    }

    const rawAccessKey = String(body.accessKeyId ?? "").trim();
    const rawSecretKey = String(body.secretAccessKey ?? "").trim();

    if ((rawAccessKey && !rawSecretKey) || (!rawAccessKey && rawSecretKey)) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message: "Provide both Access Key ID and Secret Access Key together.",
        },
        { status: 400 }
      );
    }

    const accessKeyEnc = rawAccessKey
      ? encryptSecret(rawAccessKey)
      : existing.storage_access_key_enc ?? "";
    const secretKeyEnc = rawSecretKey
      ? encryptSecret(rawSecretKey)
      : existing.storage_secret_key_enc ?? "";

    const externalId =
      existing.storage_external_id || `rb_ext_${generateOpaqueToken(12)}`;

    const [updated] = await query<TenantRecord>(
      `UPDATE tenants SET
        storage_provider = $2,
        storage_auth_mode = $3,
        storage_region = $4,
        storage_endpoint = $5,
        storage_external_id = $6,
        storage_role_arn = $7,
        storage_access_key_enc = $8,
        storage_secret_key_enc = $9,
        s3_bucket_name = $10,
        s3_prefix = $11,
        cloudfront_domain = $12,
        storage_connection_status = 'UNCONFIGURED',
        storage_last_error = '',
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [
        id,
        provider,
        authMode,
        region,
        endpoint,
        externalId,
        roleArn,
        accessKeyEnc,
        secretKeyEnc,
        bucket,
        prefix,
        customCdn,
      ]
    );

    await recordAudit({
      tenantId: id,
      ctx,
      action: "UPDATE_BYO_STORAGE_CONFIG",
      resourceType: "TENANT_STORAGE",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated ${provider} (${authMode}) connection for bucket '${bucket}' (${prefix || "/"}).`,
    });

    return NextResponse.json({
      tenant: sanitizeTenantForClient(updated),
      integrationGuide: buildIntegrationPolicyGuide(updated),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "UPDATE_STORAGE_FAILED",
        message: safeErrorMessage(err, "Failed to save storage config.", "tenants/[id]/storage:PUT"),
      },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let tenantIdForLog: string | null = null;
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    tenantIdForLog = id;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const action = String(body.action ?? "TEST_CONNECTION");

    const { ctx, error } = await requireTenantScope(
      req,
      id,
      `STORAGE_${action}`,
      { requireWrite: true }
    );
    if (error) return error;

    const tenant = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );
    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    if (action === "TEST_CONNECTION") {
      try {
        const result = await testTenantStorageConnection(tenant);
        const [updated] = await query<TenantRecord>(
          `UPDATE tenants SET
            storage_connection_status = 'CONNECTED',
            storage_last_checked_at = NOW(),
            storage_last_error = '',
            status = CASE WHEN status = 'PROVISIONING' THEN 'ACTIVE' ELSE status END,
            updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
          [id]
        );

        await recordAudit({
          tenantId: id,
          ctx,
          action: "TEST_STORAGE_CONNECTION",
          resourceType: "TENANT_STORAGE",
          resourceId: id,
          outcome: "ALLOWED",
          details: `Verified ${tenant.storage_provider} bucket '${tenant.s3_bucket_name}' in ${result.latencyMs}ms.`,
        });

        return NextResponse.json({
          result,
          tenant: sanitizeTenantForClient(updated),
        });
      } catch (connErr) {
        const message =
          connErr instanceof Error ? connErr.message : "Storage connection failed";
        const [updated] = await query<TenantRecord>(
          `UPDATE tenants SET
            storage_connection_status = 'ERROR',
            storage_last_checked_at = NOW(),
            storage_last_error = $2,
            updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
          [id, message.slice(0, 600)]
        );

        await recordErrorEvent({
          tenantId: id,
          service: "S3_ORIGIN_SYNC",
          errorCode: "BYO_STORAGE_CONNECT_FAILED",
          message,
          severity: "WARNING",
        });

        return NextResponse.json(
          {
            error: "STORAGE_CONNECTION_FAILED",
            message,
            tenant: sanitizeTenantForClient(updated),
          },
          { status: 422 }
        );
      }
    }

    if (action === "SYNC_USAGE") {
      try {
        const stats = await listAndMeasureTenantBucket(tenant, undefined, 10_000);
        const [updated] = await query<TenantRecord>(
          `UPDATE tenants SET
            storage_used_gb = $2,
            storage_connection_status = 'CONNECTED',
            storage_last_checked_at = NOW(),
            storage_last_error = '',
            updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
          [id, stats.totalGb]
        );

        await recordAudit({
          tenantId: id,
          ctx,
          action: "SYNC_STORAGE_USAGE",
          resourceType: "TENANT_STORAGE",
          resourceId: id,
          outcome: "ALLOWED",
          details: `Synced real usage from ${tenant.storage_provider} bucket '${tenant.s3_bucket_name}': ${stats.objectCount} objects (${stats.totalGb} GB)${stats.truncated ? " [truncated]" : ""}.`,
        });

        return NextResponse.json({
          stats: {
            objectCount: stats.objectCount,
            totalBytes: stats.totalBytes,
            totalGb: stats.totalGb,
            truncated: stats.truncated,
            sampleObjects: stats.objects.slice(0, 25),
          },
          tenant: sanitizeTenantForClient(updated),
        });
      } catch (syncErr) {
        const message =
          syncErr instanceof Error ? syncErr.message : "Storage sync failed";
        const [updated] = await query<TenantRecord>(
          `UPDATE tenants SET
            storage_connection_status = 'ERROR',
            storage_last_checked_at = NOW(),
            storage_last_error = $2,
            updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
          [id, message.slice(0, 600)]
        );

        await recordErrorEvent({
          tenantId: id,
          service: "S3_ORIGIN_SYNC",
          errorCode: "BYO_STORAGE_SYNC_FAILED",
          message,
          severity: "WARNING",
        });

        return NextResponse.json(
          {
            error: "STORAGE_SYNC_FAILED",
            message,
            tenant: sanitizeTenantForClient(updated),
          },
          { status: 422 }
        );
      }
    }

    return NextResponse.json(
      { error: "UNSUPPORTED_ACTION", message: `Unsupported action '${action}'.` },
      { status: 400 }
    );
  } catch (err) {
    const message = safeErrorMessage(err, "Storage operation failed.", "tenants/[id]/storage:POST");
    await recordErrorEvent({
      tenantId: tenantIdForLog,
      service: "S3_ORIGIN_SYNC",
      errorCode: "STORAGE_OPERATION_ERROR",
      message,
      severity: "CRITICAL",
    });
    return NextResponse.json(
      { error: "STORAGE_OPERATION_FAILED", message },
      { status: 500 }
    );
  }
}
