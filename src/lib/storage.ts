import {
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type _Object,
} from "@aws-sdk/client-s3";
import { AssumeRoleCommand, STSClient } from "@aws-sdk/client-sts";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { decryptSecret } from "./crypto";
import type { TenantRecord } from "./types";
import { hasPathTraversal, validateR2EndpointUrl } from "./validation";

export interface SyncedObjectSummary {
  key: string;
  sizeBytes: number;
  etag: string;
  lastModified?: string;
}

export function normalizePrefix(prefix: string): string {
  const trimmed = prefix.trim().replace(/^\/+/, "");
  if (!trimmed) return "";
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
}

/**
 * Instantiates an S3Client bound strictly to the client tenant's own AWS S3 or Cloudflare R2 account.
 */
export async function buildTenantS3Client(tenant: TenantRecord): Promise<S3Client> {
  if (!tenant.s3_bucket_name) {
    throw new Error(
      "Client bucket name is not configured yet. Connect an AWS S3 or Cloudflare R2 bucket first."
    );
  }

  if (tenant.storage_provider === "CLOUDFLARE_R2") {
    const safeEndpoint = validateR2EndpointUrl(tenant.storage_endpoint);
    if (!safeEndpoint) {
      throw new Error(
        "Valid HTTPS Cloudflare R2 endpoint URL (https://<account_id>.r2.cloudflarestorage.com) is required."
      );
    }
    if (!tenant.storage_access_key_enc || !tenant.storage_secret_key_enc) {
      throw new Error("Cloudflare R2 API Access Key ID and Secret Access Key are not saved.");
    }
    return new S3Client({
      region: tenant.storage_region || "auto",
      endpoint: safeEndpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: decryptSecret(tenant.storage_access_key_enc),
        secretAccessKey: decryptSecret(tenant.storage_secret_key_enc),
      },
    });
  }

  // AWS S3
  const region = tenant.storage_region || "us-east-1";

  if (tenant.storage_auth_mode === "IAM_ROLE_ARN") {
    if (!tenant.storage_role_arn) {
      throw new Error("AWS IAM Role ARN is required for IAM_ROLE_ARN mode.");
    }
    const baseAccessKey = tenant.storage_access_key_enc
      ? decryptSecret(tenant.storage_access_key_enc)
      : process.env.AWS_ACCESS_KEY_ID;
    const baseSecretKey = tenant.storage_secret_key_enc
      ? decryptSecret(tenant.storage_secret_key_enc)
      : process.env.AWS_SECRET_ACCESS_KEY;

    const sts = new STSClient({
      region,
      credentials:
        baseAccessKey && baseSecretKey
          ? { accessKeyId: baseAccessKey, secretAccessKey: baseSecretKey }
          : undefined,
    });

    const assumed = await sts.send(
      new AssumeRoleCommand({
        RoleArn: tenant.storage_role_arn,
        RoleSessionName: `rb-${tenant.slug.slice(0, 24)}`,
        ExternalId: tenant.storage_external_id || undefined,
        DurationSeconds: 900,
      })
    );

    if (
      !assumed.Credentials?.AccessKeyId ||
      !assumed.Credentials.SecretAccessKey
    ) {
      throw new Error("AWS STS AssumeRole did not return temporary credentials.");
    }

    return new S3Client({
      region,
      credentials: {
        accessKeyId: assumed.Credentials.AccessKeyId,
        secretAccessKey: assumed.Credentials.SecretAccessKey,
        sessionToken: assumed.Credentials.SessionToken,
      },
    });
  }

  if (!tenant.storage_access_key_enc || !tenant.storage_secret_key_enc) {
    throw new Error(
      "AWS S3 Access Key ID and Secret Access Key are not configured for this client."
    );
  }

  return new S3Client({
    region,
    credentials: {
      accessKeyId: decryptSecret(tenant.storage_access_key_enc),
      secretAccessKey: decryptSecret(tenant.storage_secret_key_enc),
    },
  });
}

export async function testTenantStorageConnection(tenant: TenantRecord): Promise<{
  connected: boolean;
  latencyMs: number;
  bucket: string;
  provider: string;
  sampleObjectCount: number;
}> {
  const start = Date.now();
  const client = await buildTenantS3Client(tenant);
  await client.send(new HeadBucketCommand({ Bucket: tenant.s3_bucket_name }));
  const listRes = await client.send(
    new ListObjectsV2Command({
      Bucket: tenant.s3_bucket_name,
      Prefix: normalizePrefix(tenant.s3_prefix),
      MaxKeys: 5,
    })
  );

  return {
    connected: true,
    latencyMs: Date.now() - start,
    bucket: tenant.s3_bucket_name,
    provider: tenant.storage_provider,
    sampleObjectCount: listRes.KeyCount ?? 0,
  };
}

export async function listAndMeasureTenantBucket(
  tenant: TenantRecord,
  prefixOverride?: string,
  maxObjects = 2000
): Promise<{
  objectCount: number;
  totalBytes: number;
  totalGb: number;
  truncated: boolean;
  objects: SyncedObjectSummary[];
}> {
  const client = await buildTenantS3Client(tenant);
  const prefix = normalizePrefix(prefixOverride ?? tenant.s3_prefix);

  let continuationToken: string | undefined;
  let totalBytes = 0;
  let objectCount = 0;
  let truncated = false;
  const objects: SyncedObjectSummary[] = [];

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: tenant.s3_bucket_name,
        Prefix: prefix || undefined,
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      })
    );

    const contents: _Object[] = res.Contents ?? [];
    for (const item of contents) {
      if (!item.Key || item.Key.endsWith("/")) continue;
      const size = Number(item.Size ?? 0);
      totalBytes += size;
      objectCount += 1;
      if (objects.length < maxObjects) {
        objects.push({
          key: item.Key,
          sizeBytes: size,
          etag: (item.ETag ?? "").replace(/"/g, ""),
          lastModified: item.LastModified?.toISOString(),
        });
      }
    }

    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
    if (continuationToken && objectCount >= maxObjects) {
      truncated = true;
    }
  } while (continuationToken && objectCount < maxObjects);

  const totalGb = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(4));
  return { objectCount, totalBytes, totalGb, truncated, objects };
}

export async function createPresignedUploadUrl(
  tenant: TenantRecord,
  objectKey: string,
  contentType: string,
  ttlSeconds = 900
): Promise<{ uploadUrl: string; expiresAtIso: string; objectKey: string }> {
  if (!objectKey || hasPathTraversal(objectKey)) {
    throw new Error("Invalid object key for upload.");
  }
  const client = await buildTenantS3Client(tenant);
  const cmd = new PutObjectCommand({
    Bucket: tenant.s3_bucket_name,
    Key: objectKey,
    ContentType: contentType,
  });
  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: ttlSeconds });
  return {
    uploadUrl,
    expiresAtIso: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    objectKey,
  };
}

export async function createPresignedReadUrl(
  tenant: TenantRecord,
  objectKey: string,
  ttlSeconds = 900
): Promise<{ signedUrl: string; expiresAtIso: string; objectKey: string }> {
  if (!objectKey || hasPathTraversal(objectKey)) {
    throw new Error("Invalid object key for read.");
  }
  const client = await buildTenantS3Client(tenant);
  const cmd = new GetObjectCommand({
    Bucket: tenant.s3_bucket_name,
    Key: objectKey,
  });
  const signedUrl = await getSignedUrl(client, cmd, { expiresIn: ttlSeconds });
  return {
    signedUrl,
    expiresAtIso: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    objectKey,
  };
}

export function buildIntegrationPolicyGuide(tenant: TenantRecord) {
  const prefix = normalizePrefix(tenant.s3_prefix);
  const bucketArn = tenant.s3_bucket_name
    ? `arn:aws:s3:::${tenant.s3_bucket_name}`
    : "arn:aws:s3:::<CLIENT_BUCKET_NAME>";
  const objectArn = prefix ? `${bucketArn}/${prefix}*` : `${bucketArn}/*`;

  return {
    tenantId: tenant.id,
    externalId: tenant.storage_external_id,
    provider: tenant.storage_provider,
    awsBucketPolicy: {
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "RazorbillScopedStudioAccess",
          Effect: "Allow",
          Action: ["s3:ListBucket", "s3:GetBucketLocation"],
          Resource: bucketArn,
          Condition: prefix ? { StringLike: { "s3:prefix": [`${prefix}*`] } } : undefined,
        },
        {
          Sid: "RazorbillScopedObjectAccess",
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
          Resource: objectArn,
        },
      ],
    },
    awsCorsConfig: [
      {
        AllowedHeaders: ["*"],
        AllowedMethods: ["GET", "PUT", "HEAD"],
        AllowedOrigins: [
          `https://${tenant.custom_domain}`,
          "http://localhost:3333",
        ],
        ExposeHeaders: ["ETag"],
        MaxAgeSeconds: 3600,
      },
    ],
  };
}
