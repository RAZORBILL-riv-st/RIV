import { NextRequest, NextResponse } from "next/server";
import {
  checkSameOrigin,
  recordAudit,
  recordErrorEvent,
  requireTenantScope,
  safeErrorMessage,
} from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne } from "@/lib/db";
import {
  createPresignedReadUrl,
  listAndMeasureTenantBucket,
  normalizePrefix,
} from "@/lib/storage";
import type { AlbumRecord, AssetRecord, TenantRecord } from "@/lib/types";
import { parseFiniteNumber, parseJsonBody } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireTenantScope(req, id, "CREATE_ALBUM", {
      requireWrite: true,
    });
    if (error) return error;

    const tenant = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );
    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const title = String(body.title ?? "").trim().slice(0, 140);
    const clientName = String(body.clientName ?? "").trim().slice(0, 140);
    if (!title || !clientName) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Album title and client name required." },
        { status: 400 }
      );
    }

    const ttlRaw =
      body.ttlSeconds !== undefined
        ? parseFiniteNumber(body.ttlSeconds, { min: 60, max: 86400, integer: true })
        : 900;
    if (ttlRaw === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "TTL seconds must be an integer between 60 and 86400." },
        { status: 400 }
      );
    }

    const albumId = newId("alb");
    const shootSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 16);
    const shootCode =
      String(body.shootCode ?? "").trim().slice(0, 64) ||
      `${tenant.slug.slice(0, 2).toUpperCase()}-${new Date().getFullYear()}-${albumId.slice(-4).toUpperCase()}`;
    const deliveryMode =
      body.deliveryMode === "SIGNED_URL" ? "SIGNED_URL" : "SIGNED_COOKIE";
    // Include unique album suffix so similarly named albums never collide on S3 prefix
    const keyPrefix = `${normalizePrefix(tenant.s3_prefix)}albums/${shootSlug || "album"}-${albumId.slice(-6)}/`;

    const [album] = await query<AlbumRecord>(
      `INSERT INTO albums (
        id, tenant_id, title, shoot_code, client_name, asset_count,
        size_gb, delivery_mode, ttl_seconds, s3_key_prefix, status
      ) VALUES ($1,$2,$3,$4,$5,0,0,$6,$7,$8,'PUBLISHED')
      RETURNING *`,
      [
        albumId,
        id,
        title,
        shootCode,
        clientName,
        deliveryMode,
        ttlRaw,
        keyPrefix,
      ]
    );

    await recordAudit({
      tenantId: id,
      ctx,
      action: "CREATE_PRIVATE_ALBUM",
      resourceType: "ALBUM",
      resourceId: albumId,
      outcome: "ALLOWED",
      details: `Created album '${title}' (${shootCode}) scoped to ${keyPrefix} (${deliveryMode}, ${ttlRaw}s TTL).`,
    });

    return NextResponse.json({ album }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "CREATE_ALBUM_FAILED", message: safeErrorMessage(err, "Failed to create album.", "tenants/[id]/albums:POST") },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const { ctx, error } = await requireTenantScope(
      req,
      id,
      "ISSUE_SIGNED_DELIVERY",
      { requireWrite: true }
    );
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const albumId = String(body.albumId ?? "").trim();
    if (!albumId) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "albumId is required." },
        { status: 400 }
      );
    }

    const album = await queryOne<AlbumRecord>(
      "SELECT * FROM albums WHERE id = $1 AND tenant_id = $2",
      [albumId, id]
    );
    if (!album) {
      return NextResponse.json(
        { error: "ALBUM_NOT_FOUND_IN_TENANT", message: "Album not found within tenant boundary." },
        { status: 404 }
      );
    }

    const tenant = await queryOne<TenantRecord>(
      "SELECT * FROM tenants WHERE id = $1",
      [id]
    );
    if (!tenant) {
      return NextResponse.json({ error: "TENANT_NOT_FOUND", message: "Tenant not found." }, { status: 404 });
    }

    const ttlRaw =
      body.ttlSeconds !== undefined
        ? parseFiniteNumber(body.ttlSeconds, { min: 60, max: 86400, integer: true })
        : album.ttl_seconds;
    if (ttlRaw === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "TTL seconds must be an integer between 60 and 86400." },
        { status: 400 }
      );
    }

    const dbAssets = await query<AssetRecord>(
      "SELECT * FROM assets WHERE album_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT 20",
      [albumId, id]
    );

    let targetKeys = dbAssets.map((a) => a.object_key);
    if (targetKeys.length === 0) {
      const bucketObjects = await listAndMeasureTenantBucket(
        tenant,
        album.s3_key_prefix,
        20
      );
      targetKeys = bucketObjects.objects.map((o) => o.key);
    }

    if (targetKeys.length === 0) {
      return NextResponse.json(
        {
          error: "NO_ASSETS_IN_ALBUM",
          message:
            "Upload at least one file to this album (or sync objects under its bucket prefix) before issuing signed delivery URLs.",
        },
        { status: 400 }
      );
    }

    const signedLinks = await Promise.all(
      targetKeys.slice(0, 10).map((key) =>
        createPresignedReadUrl(tenant, key, ttlRaw)
      )
    );

    const signedPackage = {
      mode: album.delivery_mode,
      provider: tenant.storage_provider,
      originBucket: `${tenant.storage_provider}://${tenant.s3_bucket_name}/${album.s3_key_prefix}`,
      edgeEndpoint: signedLinks[0].signedUrl,
      expiresAtIso: signedLinks[0].expiresAtIso,
      ttlSeconds: ttlRaw,
      signedAssets: signedLinks,
      headers: [] as string[],
    };

    await recordAudit({
      tenantId: id,
      ctx,
      action: "ISSUE_STORAGE_SIGNED_URLS",
      resourceType: "ALBUM",
      resourceId: album.id,
      outcome: "ALLOWED",
      details: `Issued ${signedLinks.length} real presigned ${tenant.storage_provider} URLs (TTL ${ttlRaw}s) for ${album.shoot_code}.`,
    });

    return NextResponse.json({ signedPackage, album });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to issue signed delivery URLs";
    await recordErrorEvent({
      tenantId: tenantIdForLog,
      service: "CLOUDFRONT_SIGNER",
      errorCode: "PRESIGN_READ_FAILED",
      message,
      severity: "WARNING",
    });
    return NextResponse.json(
      { error: "SIGNED_DELIVERY_FAILED", message },
      { status: 422 }
    );
  }
}
