import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireTenantScope, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne, withTransaction } from "@/lib/db";
import {
  createPresignedReadUrl,
  createPresignedUploadUrl,
  normalizePrefix,
} from "@/lib/storage";
import type { AlbumRecord, AssetRecord, TenantRecord } from "@/lib/types";
import {
  hasPathTraversal,
  parseFiniteNumber,
  parseJsonBody,
  validateUploadContentType,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const MAX_SINGLE_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB single PUT limit

function sanitizeFilename(name: string): string {
  return name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; albumId: string }> }
) {
  try {
    await ensureDatabaseReady();
    const { id, albumId } = await context.params;
    const { error } = await requireTenantScope(req, id, "READ_ALBUM_ASSETS");
    if (error) return error;

    const album = await queryOne<AlbumRecord>(
      "SELECT * FROM albums WHERE id = $1 AND tenant_id = $2",
      [albumId, id]
    );
    if (!album) {
      return NextResponse.json({ error: "ALBUM_NOT_FOUND", message: "Album not found." }, { status: 404 });
    }

    const assets = await query<AssetRecord>(
      "SELECT * FROM assets WHERE album_id = $1 AND tenant_id = $2 ORDER BY created_at DESC",
      [albumId, id]
    );

    return NextResponse.json({ album, assets });
  } catch (err) {
    return NextResponse.json(
      {
        error: "READ_ASSETS_FAILED",
        message: safeErrorMessage(err, "Failed to list album assets.", "tenants/[id]/albums/assets:GET"),
      },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; albumId: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id, albumId } = await context.params;
    const { ctx, error } = await requireTenantScope(req, id, "MANAGE_ALBUM_ASSETS", {
      requireWrite: true,
    });
    if (error) return error;

    const [tenant, album] = await Promise.all([
      queryOne<TenantRecord>("SELECT * FROM tenants WHERE id = $1", [id]),
      queryOne<AlbumRecord>(
        "SELECT * FROM albums WHERE id = $1 AND tenant_id = $2",
        [albumId, id]
      ),
    ]);

    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }
    if (!album) {
      return NextResponse.json({ error: "ALBUM_NOT_FOUND", message: "Album not found." }, { status: 404 });
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const action = String(body.action ?? "");

    if (action === "PRESIGN_UPLOAD") {
      const rawFilename = String(body.filename ?? "").trim();
      const safeName = sanitizeFilename(rawFilename);
      const contentType = validateUploadContentType(
        body.contentType ?? "application/octet-stream"
      );

      if (!safeName || safeName === "." || safeName === "..") {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Valid filename is required." },
          { status: 400 }
        );
      }
      if (!contentType) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Unsupported or unsafe content type for gallery asset upload." },
          { status: 400 }
        );
      }

      const objectKey = `${normalizePrefix(album.s3_key_prefix)}${Date.now()}-${safeName}`;
      const signed = await createPresignedUploadUrl(
        tenant,
        objectKey,
        contentType,
        900
      );

      return NextResponse.json({
        ...signed,
        bucket: tenant.s3_bucket_name,
        provider: tenant.storage_provider,
      });
    }

    if (action === "CONFIRM_UPLOAD") {
      const objectKey = String(body.objectKey ?? "").trim();
      const filename = sanitizeFilename(String(body.filename ?? ""));
      const mimeType = validateUploadContentType(body.mimeType ?? "image/jpeg");
      const sizeBytes = parseFiniteNumber(body.sizeBytes, {
        min: 1,
        max: MAX_SINGLE_UPLOAD_BYTES,
        integer: true,
      });
      const etag = String(body.etag ?? "").replace(/"/g, "").slice(0, 128);

      if (!objectKey || !filename || sizeBytes === null) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message: "objectKey, filename, and valid positive sizeBytes are required.",
          },
          { status: 400 }
        );
      }
      if (!mimeType) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Unsupported or unsafe MIME type." },
          { status: 400 }
        );
      }

      if (
        hasPathTraversal(objectKey) ||
        !objectKey.startsWith(normalizePrefix(album.s3_key_prefix))
      ) {
        return NextResponse.json(
          {
            error: "INVALID_OBJECT_KEY",
            message: "Object key does not match the album's scoped prefix.",
          },
          { status: 400 }
        );
      }

      const assetId = newId("ast");
      const asset = await withTransaction(async (client) => {
        const res = await client.query<AssetRecord>(
          `INSERT INTO assets (
            id, album_id, tenant_id, object_key, filename, mime_type, size_bytes, etag, uploaded_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
          ON CONFLICT (tenant_id, object_key) DO UPDATE SET
            size_bytes = EXCLUDED.size_bytes,
            etag = EXCLUDED.etag
          WHERE assets.album_id = EXCLUDED.album_id
          RETURNING *`,
          [
            assetId,
            albumId,
            id,
            objectKey,
            filename,
            mimeType,
            sizeBytes,
            etag,
            ctx.actorId,
          ]
        );

        if (res.rows.length === 0) {
          throw new Error("OBJECT_KEY_ALBUM_CONFLICT");
        }

        await client.query(
          `UPDATE albums SET
            asset_count = (SELECT COUNT(*)::int FROM assets WHERE album_id = $1),
            size_gb = COALESCE((SELECT ROUND((SUM(size_bytes)::numeric / 1073741824.0), 4) FROM assets WHERE album_id = $1), 0)
           WHERE id = $1`,
          [albumId]
        );

        await client.query(
          `UPDATE tenants SET
            storage_used_gb = COALESCE((SELECT ROUND((SUM(size_bytes)::numeric / 1073741824.0), 4) FROM assets WHERE tenant_id = $1), 0),
            updated_at = NOW()
           WHERE id = $1`,
          [id]
        );

        return res.rows[0];
      });

      await recordAudit({
        tenantId: id,
        ctx,
        action: "UPLOAD_ALBUM_ASSET",
        resourceType: "ASSET",
        resourceId: asset.id,
        outcome: "ALLOWED",
        details: `Uploaded '${filename}' (${sizeBytes} bytes) to ${tenant.storage_provider} (${objectKey}).`,
      });

      return NextResponse.json({ asset }, { status: 201 });
    }

    if (action === "PRESIGN_READ") {
      const assetId = String(body.assetId ?? "").trim();
      const asset = await queryOne<AssetRecord>(
        "SELECT * FROM assets WHERE id = $1 AND album_id = $2 AND tenant_id = $3",
        [assetId, albumId, id]
      );
      if (!asset) {
        return NextResponse.json({ error: "ASSET_NOT_FOUND", message: "Asset not found." }, { status: 404 });
      }
      const ttl =
        body.ttlSeconds !== undefined
          ? parseFiniteNumber(body.ttlSeconds, { min: 60, max: 86400, integer: true })
          : album.ttl_seconds;
      if (ttl === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "TTL seconds must be an integer between 60 and 86400." },
          { status: 400 }
        );
      }
      const signed = await createPresignedReadUrl(tenant, asset.object_key, ttl);
      return NextResponse.json({ ...signed, ttlSeconds: ttl });
    }

    return NextResponse.json(
      { error: "UNSUPPORTED_ACTION", message: `Unsupported action '${action}'.` },
      { status: 400 }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "OBJECT_KEY_ALBUM_CONFLICT") {
      return NextResponse.json(
        { error: "OBJECT_KEY_CONFLICT", message: "Object key already belongs to another album." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      {
        error: "ASSET_OPERATION_FAILED",
        message: safeErrorMessage(err, "Asset operation failed.", "tenants/[id]/albums/assets:POST"),
      },
      { status: 500 }
    );
  }
}
