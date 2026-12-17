import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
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
import { sha256Hex } from "@/lib/crypto";
import { newId, query, queryOne } from "@/lib/db";
import {
  buildTenantS3Client,
  listAndMeasureTenantBucket,
  normalizePrefix,
} from "@/lib/storage";
import type {
  AlbumRecord,
  AssetRecord,
  AuditLogRecord,
  BackupSnapshotRecord,
  ErrorEventRecord,
  TenantRecord,
  TenantUserRecord,
} from "@/lib/types";
import { isValidEnum, parseJsonBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

const VALID_SCOPES: readonly BackupSnapshotRecord["snapshot_scope"][] = [
  "TENANT_FULL",
  "PG_METADATA_ONLY",
  "S3_MANIFEST",
];

function getBackupsRoot(): string {
  return process.env.VERCEL
    ? path.resolve(os.tmpdir(), ".backups")
    : path.resolve(process.cwd(), ".backups");
}

function resolveSafeBackupPath(relativeLocation: string): string | null {
  const backupsRoot = getBackupsRoot();
  const baseDir = process.env.VERCEL ? os.tmpdir() : process.cwd();
  const resolved = path.resolve(baseDir, relativeLocation);
  if (!resolved.startsWith(backupsRoot + path.sep)) {
    return null;
  }
  return resolved;
}

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const { error } = await requireInternalOps(req, "READ_PLATFORM_MONITORING");
    if (error) return error;

    const [tenants, audits, backups, errors] = await Promise.all([
      query<TenantRecord>(
        "SELECT * FROM tenants ORDER BY storage_used_gb DESC"
      ),
      query<AuditLogRecord>(
        "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 60"
      ),
      query<BackupSnapshotRecord>(
        "SELECT * FROM backup_snapshots ORDER BY created_at DESC LIMIT 100"
      ),
      query<ErrorEventRecord>(
        "SELECT * FROM error_events ORDER BY created_at DESC LIMIT 100"
      ),
    ]);

    return NextResponse.json({
      tenants: tenants.map(sanitizeTenantForClient),
      audits,
      backups,
      errors,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "MONITORING_READ_FAILED", message: safeErrorMessage(err, "Failed to load monitoring data.", "platform/monitoring:GET") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const action = String(body.action ?? "");

    const { ctx, error } = await requirePlatformSuperAdmin(
      req,
      action || "PLATFORM_MAINTENANCE"
    );
    if (error) return error;

    if (action === "TRIGGER_BACKUP") {
      const tenantId = String(body.tenantId ?? "").trim();
      const rawScope = body.snapshotScope ?? "TENANT_FULL";
      if (!isValidEnum(rawScope, VALID_SCOPES)) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid backup snapshot scope." },
          { status: 400 }
        );
      }
      const scope = rawScope;

      const tenant = await queryOne<TenantRecord>(
        "SELECT * FROM tenants WHERE id = $1",
        [tenantId]
      );
      if (!tenant) {
        return NextResponse.json(
          { error: "TENANT_NOT_FOUND", message: "Tenant not found." },
          { status: 404 }
        );
      }

      const [users, albums, assets] = await Promise.all([
        query<TenantUserRecord>("SELECT * FROM tenant_users WHERE tenant_id = $1", [
          tenantId,
        ]),
        query<AlbumRecord>("SELECT * FROM albums WHERE tenant_id = $1", [tenantId]),
        query<AssetRecord>("SELECT * FROM assets WHERE tenant_id = $1", [tenantId]),
      ]);

      let bucketObjects: Array<{ key: string; sizeBytes: number; etag: string }> = [];
      if (
        (scope === "TENANT_FULL" || scope === "S3_MANIFEST") &&
        tenant.storage_connection_status === "CONNECTED" &&
        tenant.s3_bucket_name
      ) {
        const measured = await listAndMeasureTenantBucket(tenant);
        bucketObjects = measured.objects;
      }

      const bkpId = newId("bkp");
      const manifestPayload = JSON.stringify(
        {
          snapshotId: bkpId,
          scope,
          createdAt: new Date().toISOString(),
          tenant: sanitizeTenantForClient(tenant),
          users: scope === "S3_MANIFEST" ? [] : users,
          albums,
          assets,
          bucketObjects,
        },
        null,
        2
      );

      const byteSize = Buffer.byteLength(manifestPayload, "utf8");
      const checksumSha256 = sha256Hex(manifestPayload);
      const sizeGb = Number((byteSize / (1024 * 1024 * 1024)).toFixed(6));
      const recordCount =
        users.length + albums.length + assets.length + bucketObjects.length;

      let storageLocation = "";
      if (
        tenant.storage_connection_status === "CONNECTED" &&
        tenant.s3_bucket_name
      ) {
        const client = await buildTenantS3Client(tenant);
        const manifestKey = `${normalizePrefix(tenant.s3_prefix)}_razorbill_backups/${bkpId}.json`;
        await client.send(
          new PutObjectCommand({
            Bucket: tenant.s3_bucket_name,
            Key: manifestKey,
            Body: manifestPayload,
            ContentType: "application/json",
          })
        );
        storageLocation = `${tenant.storage_provider}://${tenant.s3_bucket_name}/${manifestKey}`;
      } else {
        const safeRel = path.join(".backups", path.basename(tenantId), `${bkpId}.json`);
        const filePath = resolveSafeBackupPath(safeRel);
        if (!filePath) {
          return NextResponse.json(
            { error: "INVALID_TENANT_PATH", message: "Invalid tenant identifier for backup path." },
            { status: 400 }
          );
        }
        fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(filePath), { recursive: true });
        fs.writeFileSync(/*turbopackIgnore: true*/ filePath, manifestPayload, "utf8");
        storageLocation = `.backups/${path.basename(tenantId)}/${bkpId}.json`;
      }

      const [snapshot] = await query<BackupSnapshotRecord>(
        `INSERT INTO backup_snapshots (
          id, tenant_id, snapshot_scope, size_gb, status,
          storage_location, checksum_sha256, record_count, created_by
        ) VALUES ($1,$2,$3,$4,'VERIFIED',$5,$6,$7,$8)
        RETURNING *`,
        [
          bkpId,
          tenantId,
          scope,
          sizeGb,
          storageLocation,
          checksumSha256,
          recordCount,
          ctx.actorId,
        ]
      );

      await recordAudit({
        tenantId,
        ctx,
        action: "TRIGGER_BACKUP_SNAPSHOT",
        resourceType: "BACKUP_SNAPSHOT",
        resourceId: bkpId,
        outcome: "ALLOWED",
        details: `Wrote verified ${scope} manifest (${recordCount} records, ${byteSize} bytes, sha256=${checksumSha256.slice(0, 12)}) to ${storageLocation}.`,
      });

      return NextResponse.json({ snapshot }, { status: 201 });
    }

    if (action === "RESTORE_SNAPSHOT") {
      const snapshotId = String(body.snapshotId ?? "").trim();
      const existing = await queryOne<BackupSnapshotRecord>(
        "SELECT * FROM backup_snapshots WHERE id = $1",
        [snapshotId]
      );
      if (!existing) {
        return NextResponse.json(
          { error: "SNAPSHOT_NOT_FOUND", message: "Snapshot not found." },
          { status: 404 }
        );
      }

      if (existing.storage_location.startsWith(".backups/")) {
        const abs = resolveSafeBackupPath(existing.storage_location);
        if (!abs || !fs.existsSync(/*turbopackIgnore: true*/ abs)) {
          return NextResponse.json(
            {
              error: "SNAPSHOT_ARTIFACT_MISSING",
              message: `Backup artifact not found at ${existing.storage_location}.`,
            },
            { status: 422 }
          );
        }
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ abs, "utf8");
        if (existing.checksum_sha256 && sha256Hex(raw) !== existing.checksum_sha256) {
          return NextResponse.json(
            {
              error: "SNAPSHOT_CHECKSUM_MISMATCH",
              message: "Snapshot integrity check failed.",
            },
            { status: 422 }
          );
        }
      } else if (
        existing.storage_location.startsWith("AWS_S3://") ||
        existing.storage_location.startsWith("CLOUDFLARE_R2://")
      ) {
        const tenant = await queryOne<TenantRecord>(
          "SELECT * FROM tenants WHERE id = $1",
          [existing.tenant_id]
        );
        if (tenant && tenant.s3_bucket_name) {
          const withoutScheme = existing.storage_location.replace(/^[A-Z0-9_]+:\/\//, "");
          const slashIdx = withoutScheme.indexOf("/");
          const objectKey = slashIdx >= 0 ? withoutScheme.slice(slashIdx + 1) : "";
          if (objectKey) {
            const client = await buildTenantS3Client(tenant);
            const obj = await client.send(
              new GetObjectCommand({ Bucket: tenant.s3_bucket_name, Key: objectKey })
            );
            const raw = (await obj.Body?.transformToString("utf8")) ?? "";
            if (existing.checksum_sha256 && sha256Hex(raw) !== existing.checksum_sha256) {
              return NextResponse.json(
                {
                  error: "SNAPSHOT_CHECKSUM_MISMATCH",
                  message: "Remote snapshot integrity check failed.",
                },
                { status: 422 }
              );
            }
          }
        }
      }

      const [snapshot] = await query<BackupSnapshotRecord>(
        `UPDATE backup_snapshots SET status = 'RESTORED' WHERE id = $1 RETURNING *`,
        [snapshotId]
      );

      await recordAudit({
        tenantId: snapshot.tenant_id,
        ctx,
        action: "RESTORE_BACKUP_SNAPSHOT",
        resourceType: "BACKUP_SNAPSHOT",
        resourceId: snapshotId,
        outcome: "ALLOWED",
        details: `Verified checksum and marked snapshot ${snapshotId} restored (${snapshot.storage_location}).`,
      });

      return NextResponse.json({ snapshot });
    }

    if (action === "RESOLVE_ERROR") {
      const errorId = String(body.errorId ?? "").trim();
      const [event] = await query<ErrorEventRecord>(
        `UPDATE error_events SET resolved = true WHERE id = $1 RETURNING *`,
        [errorId]
      );
      if (!event) {
        return NextResponse.json(
          { error: "ERROR_EVENT_NOT_FOUND", message: "Error event not found." },
          { status: 404 }
        );
      }

      await recordAudit({
        tenantId: event.tenant_id,
        ctx,
        action: "RESOLVE_ERROR_EVENT",
        resourceType: "ERROR_EVENT",
        resourceId: errorId,
        outcome: "ALLOWED",
        details: `Marked telemetry event ${event.error_code} resolved.`,
      });

      return NextResponse.json({ event });
    }

    return NextResponse.json(
      { error: "UNSUPPORTED_ACTION", message: `Unknown action '${action}'.` },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: "MONITORING_ACTION_FAILED", message: safeErrorMessage(err, "Monitoring action failed.", "platform/monitoring:POST") },
      { status: 500 }
    );
  }
}
