"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";
import { StatusPill } from "@/components/StatusPill";
import type {
  AlbumRecord,
  AssetRecord,
  AuditLogRecord,
  StorageAuthMode,
  StorageProvider,
  TenantRecord,
  TenantUserPermissions,
  TenantUserRecord,
} from "@/lib/types";

interface SignedPackagePreview {
  mode: string;
  provider?: string;
  originBucket: string;
  edgeEndpoint: string;
  expiresAtIso: string;
  ttlSeconds: number;
  signedAssets?: Array<{ objectKey: string; signedUrl: string; expiresAtIso: string }>;
  headers: string[];
}

interface IntegrationGuide {
  tenantId: string;
  externalId: string;
  provider: string;
  awsBucketPolicy: unknown;
  awsCorsConfig: unknown;
}

export default function TenantDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const tenantId = params.id;
  const { authFetch, identity } = useRazorbillAuth();

  const [tenant, setTenant] = useState<TenantRecord | null>(null);
  const [guide, setGuide] = useState<IntegrationGuide | null>(null);
  const [users, setUsers] = useState<TenantUserRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [audits, setAudits] = useState<AuditLogRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [signedPreview, setSignedPreview] =
    useState<SignedPackagePreview | null>(null);

  // Storage connection form
  const [storageForm, setStorageForm] = useState({
    storageProvider: "AWS_S3" as StorageProvider,
    storageAuthMode: "ACCESS_KEYS" as StorageAuthMode,
    s3BucketName: "",
    s3Prefix: "",
    storageRegion: "us-east-1",
    storageEndpoint: "",
    storageRoleArn: "",
    cloudfrontDomain: "",
    accessKeyId: "",
    secretAccessKey: "",
  });
  const [storageBusy, setStorageBusy] = useState(false);

  // Album asset inspection & direct upload
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [albumAssets, setAlbumAssets] = useState<AssetRecord[]>([]);
  const [uploading, setUploading] = useState(false);

  const [newAlbum, setNewAlbum] = useState({
    title: "",
    clientName: "",
    deliveryMode: "SIGNED_URL",
    ttlSeconds: "900",
  });

  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    role: "STUDIO_PRODUCER",
  });

  const [quotaGb, setQuotaGb] = useState("");
  const [customDomainDraft, setCustomDomainDraft] = useState("");
  const [brandThemeDraft, setBrandThemeDraft] = useState("");

  const loadTenant = useCallback(async () => {
    setAuthError(null);
    const res = await authFetch(`/api/tenants/${tenantId}`);
    const data = await res.json();
    if (!res.ok) {
      setAuthError(`${data.error}: ${data.message}`);
      setTenant(null);
      return;
    }
    const t: TenantRecord = data.tenant;
    setTenant(t);
    setGuide(data.integrationGuide ?? null);
    setUsers(data.users || []);
    setAlbums(data.albums || []);
    setAudits(data.audits || []);
    setQuotaGb(String(t?.storage_quota_gb ?? ""));
    setCustomDomainDraft(t?.custom_domain ?? "");
    setBrandThemeDraft(t?.brand_theme_ref ?? "");
    setStorageForm((prev) => ({
      ...prev,
      storageProvider: t.storage_provider ?? "AWS_S3",
      storageAuthMode: t.storage_auth_mode ?? "ACCESS_KEYS",
      s3BucketName: t.s3_bucket_name ?? "",
      s3Prefix: t.s3_prefix ?? "",
      storageRegion: t.storage_region ?? "us-east-1",
      storageEndpoint: t.storage_endpoint ?? "",
      storageRoleArn: t.storage_role_arn ?? "",
      cloudfrontDomain: t.cloudfront_domain ?? "",
      accessKeyId: "",
      secretAccessKey: "",
    }));
  }, [authFetch, tenantId]);

  useEffect(() => {
    if (identity?.id) {
      loadTenant();
    }
  }, [loadTenant, identity?.id]);

  async function saveStorageConfig(e: React.FormEvent) {
    e.preventDefault();
    setStorageBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/tenants/${tenantId}/storage`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(storageForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to save storage config");
      setBanner(
        `Saved ${data.tenant?.storage_provider} configuration for bucket '${data.tenant?.s3_bucket_name}'. Click Test Connection to verify.`
      );
      await loadTenant();
    } catch (err) {
      setBanner(`ERROR: ${err instanceof Error ? err.message : "Save failed"}`);
    } finally {
      setStorageBusy(false);
    }
  }

  async function runStorageAction(action: "TEST_CONNECTION" | "SYNC_USAGE") {
    setStorageBusy(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/tenants/${tenantId}/storage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Storage check failed");
      }
      if (action === "TEST_CONNECTION") {
        setBanner(
          `Connected to ${data.result?.provider} bucket '${data.result?.bucket}' in ${data.result?.latencyMs}ms.`
        );
      } else {
        setBanner(
          `Synced real bucket usage: ${data.stats?.objectCount} objects (${data.stats?.totalGb} GB).`
        );
      }
      await loadTenant();
    } catch (err) {
      setBanner(
        `STORAGE ERROR: ${err instanceof Error ? err.message : "Check failed"}`
      );
      await loadTenant();
    } finally {
      setStorageBusy(false);
    }
  }

  async function loadAlbumAssets(albumId: string) {
    setActiveAlbumId(albumId);
    const res = await authFetch(
      `/api/tenants/${tenantId}/albums/${albumId}/assets`
    );
    const data = await res.json();
    if (res.ok) {
      setAlbumAssets(data.assets || []);
    }
  }

  async function handleFileUpload(albumId: string, file: File) {
    setUploading(true);
    setBanner(null);
    try {
      const presignRes = await authFetch(
        `/api/tenants/${tenantId}/albums/${albumId}/assets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "PRESIGN_UPLOAD",
            filename: file.name,
            contentType: file.type || "application/octet-stream",
          }),
        }
      );
      const presignData = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presignData.message || "Failed to generate upload URL");
      }

      const putRes = await fetch(presignData.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(
          `Direct bucket upload failed (HTTP ${putRes.status}). Verify CORS policy on client bucket.`
        );
      }

      const etag = putRes.headers.get("etag") ?? "";
      const confirmRes = await authFetch(
        `/api/tenants/${tenantId}/albums/${albumId}/assets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "CONFIRM_UPLOAD",
            objectKey: presignData.objectKey,
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            etag,
          }),
        }
      );
      const confirmData = await confirmRes.json();
      if (!confirmRes.ok) {
        throw new Error(confirmData.message || "Failed to record uploaded asset");
      }

      setBanner(`Uploaded '${file.name}' directly to client ${presignData.provider} bucket.`);
      await loadAlbumAssets(albumId);
      await loadTenant();
    } catch (err) {
      setBanner(
        `UPLOAD FAILED: ${err instanceof Error ? err.message : "Upload error"}`
      );
    } finally {
      setUploading(false);
    }
  }

  async function issueSignedPolicy(albumId: string) {
    setBanner(null);
    const res = await authFetch(`/api/tenants/${tenantId}/albums`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ albumId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.error} — ${data.message}`);
      return;
    }
    setSignedPreview(data.signedPackage);
    setBanner(
      `Issued live ${data.signedPackage.provider} presigned delivery URLs (${data.signedPackage.ttlSeconds}s TTL).`
    );
    await loadTenant();
  }

  async function createAlbum(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await authFetch(`/api/tenants/${tenantId}/albums`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newAlbum,
        ttlSeconds: Number(newAlbum.ttlSeconds) || 900,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.message}`);
      return;
    }
    setNewAlbum({
      title: "",
      clientName: "",
      deliveryMode: "SIGNED_URL",
      ttlSeconds: "900",
    });
    setBanner(`Created album '${data.album?.title}'. Upload files to populate storage usage.`);
    await loadTenant();
  }

  async function addTenantUser(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const res = await authFetch(`/api/tenants/${tenantId}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.message}`);
      return;
    }
    setNewUser({ fullName: "", email: "", role: "STUDIO_PRODUCER" });
    setBanner(`Added user ${data.user?.email} inside tenant ${tenantId}.`);
    await loadTenant();
  }

  async function togglePermission(
    user: TenantUserRecord,
    key: keyof TenantUserPermissions
  ) {
    const res = await authFetch(`/api/tenants/${tenantId}/users`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: user.id,
        permissions: { [key]: !user.permissions[key] },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.message}`);
      return;
    }
    await loadTenant();
  }

  async function runLifecycleAction(
    action:
      | "SUSPEND"
      | "ACTIVATE"
      | "RESTORE_ACTIVE"
      | "UPDATE_QUOTA"
      | "SCHEDULE_DELETION"
  ) {
    setBanner(null);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === "UPDATE_QUOTA") {
        payload.storageQuotaGb = Number(quotaGb) || tenant?.storage_quota_gb;
      }
      const res = await authFetch(`/api/tenants/${tenantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(`BLOCKED (${res.status}): ${data.message}`);
        return;
      }
      setBanner(`Executed ${action} on ${data.tenant?.studio_name}.`);
      await loadTenant();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Action failed");
    }
  }

  async function saveBranding(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch(`/api/tenants/${tenantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customDomain: customDomainDraft,
        brandThemeRef: brandThemeDraft,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.message}`);
      return;
    }
    setBanner("Updated tenant branding & custom website hostname.");
    await loadTenant();
  }

  async function deleteTenantWorkflow(permanent: boolean) {
    const res = await authFetch(
      `/api/tenants/${tenantId}${permanent ? "?permanent=true" : ""}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      setBanner(`BLOCKED (${res.status}): ${data.message}`);
      return;
    }
    if (data.purged) {
      router.push("/platform");
      return;
    }
    setBanner(
      "Tenant placed in PENDING_DELETION quarantine. Click Permanent Purge to complete deletion."
    );
    await loadTenant();
  }

  return (
    <InternalShell
      systemBadge="Platform Core — Client Storage Integration, Albums & Permissions"
      systemTitle={tenant ? tenant.studio_name : `Studio (${tenantId})`}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/platform"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-ash hover:text-obsidian"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Studio Accounts
          </Link>
          {tenant && <StatusPill status={tenant.status} />}
        </div>

        {authError ? (
          <div className="rounded-xl border-2 border-obsidian bg-white p-8 shadow-card">
            <div className="flex items-start gap-4">
              <ShieldAlert className="h-7 w-7 shrink-0 text-obsidian" />
              <div>
                <span className="font-mono text-xs uppercase tracking-widest text-slate">
                  Access Denied
                </span>
                <h2 className="mt-1 text-xl font-semibold text-obsidian">
                  Tenant Isolation Guard
                </h2>
                <p className="mt-2 font-mono text-xs text-ash">{authError}</p>
              </div>
            </div>
          </div>
        ) : tenant ? (
          <>
            {banner && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg border border-obsidian bg-white px-4 py-2.5 font-mono text-xs text-obsidian"
              >
                {banner}
              </div>
            )}

            {/* Client ID & Storage Metadata Strip */}
            <div className="grid gap-4 rounded-xl border border-obsidian bg-obsidian p-6 text-white sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  Client Software ID
                </span>
                <p className="mt-1 font-mono text-xs font-semibold">
                  {tenant.id}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  External ID: {tenant.storage_external_id || "—"}
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  BYO Storage ({tenant.storage_provider})
                </span>
                <p className="mt-1 font-mono text-xs font-semibold">
                  {tenant.s3_bucket_name || "Not Configured"}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  Status: {tenant.storage_connection_status}
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  Synced Bucket Usage
                </span>
                <p className="mt-1 font-mono text-xs font-semibold tabular-nums">
                  {Number(tenant.storage_used_gb).toFixed(4)} / {tenant.storage_quota_gb} GB
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  Prefix: {tenant.s3_prefix || "/"}
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  Linked Client Website
                </span>
                <p className="mt-1 font-mono text-xs font-semibold">
                  {tenant.custom_domain}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                  Theme: {tenant.brand_theme_ref}
                </p>
              </div>
            </div>

            {/* Client Storage Integration (AWS S3 / Cloudflare R2) */}
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={saveStorageConfig}
                className="rounded-xl border border-hairline bg-white p-6 space-y-4 lg:col-span-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-obsidian" />
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                      Client Storage Integration (AWS S3 / Cloudflare R2)
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 py-0.5 font-mono text-[10px] text-obsidian">
                    {tenant.credentials_configured ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Credentials Encrypted
                      </>
                    ) : (
                      "No Keys Saved"
                    )}
                  </span>
                </div>

                {tenant.storage_last_error && (
                  <div className="rounded-lg border border-obsidian bg-alabaster px-3 py-2 font-mono text-[11px] text-obsidian">
                    Last Error: {tenant.storage_last_error}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Storage Provider
                    </label>
                    <select
                      value={storageForm.storageProvider}
                      onChange={(e) => {
                        const provider = e.target.value as StorageProvider;
                        setStorageForm({
                          ...storageForm,
                          storageProvider: provider,
                          storageAuthMode:
                            provider === "CLOUDFLARE_R2"
                              ? "ACCESS_KEYS"
                              : storageForm.storageAuthMode,
                          storageRegion:
                            provider === "CLOUDFLARE_R2" ? "auto" : "us-east-1",
                        });
                      }}
                      className="mt-1 w-full rounded-md border border-mist bg-white px-3 py-2 text-xs"
                    >
                      <option value="AWS_S3">AWS S3 (Client AWS Account)</option>
                      <option value="CLOUDFLARE_R2">
                        Cloudflare R2 (Client Cloudflare Account)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Authentication Mode
                    </label>
                    <select
                      value={storageForm.storageAuthMode}
                      disabled={storageForm.storageProvider === "CLOUDFLARE_R2"}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          storageAuthMode: e.target.value as StorageAuthMode,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist bg-white px-3 py-2 text-xs disabled:bg-alabaster"
                    >
                      <option value="ACCESS_KEYS">Access Key ID + Secret Key</option>
                      <option value="IAM_ROLE_ARN">
                        AWS Cross-Account IAM Role ARN
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Bucket Name *
                    </label>
                    <input
                      required
                      placeholder="client-studio-photos"
                      value={storageForm.s3BucketName}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          s3BucketName: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Key Prefix
                    </label>
                    <input
                      placeholder="tenants/studio/"
                      value={storageForm.s3Prefix}
                      onChange={(e) =>
                        setStorageForm({ ...storageForm, s3Prefix: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Region
                    </label>
                    <input
                      placeholder="us-east-1 or auto"
                      value={storageForm.storageRegion}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          storageRegion: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Optional Edge / Custom CDN Hostname
                    </label>
                    <input
                      placeholder="cdn.clientstudio.com"
                      value={storageForm.cloudfrontDomain}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          cloudfrontDomain: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  {storageForm.storageProvider === "CLOUDFLARE_R2" && (
                    <div className="sm:col-span-2">
                      <label className="block font-mono text-[10px] uppercase text-slate">
                        Cloudflare R2 Endpoint URL *
                      </label>
                      <input
                        required
                        placeholder="https://<account_id>.r2.cloudflarestorage.com"
                        value={storageForm.storageEndpoint}
                        onChange={(e) =>
                          setStorageForm({
                            ...storageForm,
                            storageEndpoint: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  )}

                  {storageForm.storageAuthMode === "IAM_ROLE_ARN" &&
                    storageForm.storageProvider === "AWS_S3" && (
                      <div className="sm:col-span-2">
                        <label className="block font-mono text-[10px] uppercase text-slate">
                          Client AWS IAM Role ARN *
                        </label>
                        <input
                          required
                          placeholder="arn:aws:iam::123456789012:role/RazorbillVaultAccess"
                          value={storageForm.storageRoleArn}
                          onChange={(e) =>
                            setStorageForm({
                              ...storageForm,
                              storageRoleArn: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    )}

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Access Key ID{" "}
                      {tenant.credentials_configured ? "(leave blank to keep)" : ""}
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder={
                        tenant.credentials_configured ? "••••••••••••" : "AKIA... or R2 key"
                      }
                      value={storageForm.accessKeyId}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          accessKeyId: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-mono text-[10px] uppercase text-slate">
                      Secret Access Key{" "}
                      {tenant.credentials_configured ? "(leave blank to keep)" : ""}
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder={
                        tenant.credentials_configured ? "••••••••••••" : "Secret key"
                      }
                      value={storageForm.secretAccessKey}
                      onChange={(e) =>
                        setStorageForm({
                          ...storageForm,
                          secretAccessKey: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={storageBusy}
                    className="rounded-md bg-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-50"
                  >
                    Save Storage Config
                  </button>
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => runStorageAction("TEST_CONNECTION")}
                    className="rounded-md border border-obsidian bg-white px-4 py-2 font-mono text-xs font-semibold text-obsidian hover:bg-alabaster disabled:opacity-50"
                  >
                    Test Connection
                  </button>
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => runStorageAction("SYNC_USAGE")}
                    className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-paper px-4 py-2 font-mono text-xs text-obsidian hover:border-obsidian disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sync Usage from Bucket
                  </button>
                </div>
              </form>

              {/* Website Link & Bucket Policy Reference */}
              <div className="rounded-xl border border-hairline bg-paper p-6 space-y-3 lg:col-span-5">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                  Client Website &amp; Bucket Link Guide
                </h3>
                <p className="text-xs leading-relaxed text-ash">
                  Use this generated <strong>Client Tenant ID</strong> and{" "}
                  <strong>External ID</strong> when configuring the client&apos;s
                  website and AWS S3 / Cloudflare R2 permissions:
                </p>
                <div className="rounded-lg border border-hairline bg-white p-3 font-mono text-[11px] space-y-1">
                  <p>
                    <span className="text-slate">CLIENT_ID:</span>{" "}
                    <strong className="text-obsidian">{tenant.id}</strong>
                  </p>
                  <p>
                    <span className="text-slate">EXTERNAL_ID:</span>{" "}
                    <strong className="text-obsidian">
                      {tenant.storage_external_id}
                    </strong>
                  </p>
                </div>
                {guide && (
                  <div>
                    <p className="font-mono text-[10px] uppercase text-slate">
                      Scoped IAM / Bucket Policy
                    </p>
                    <pre className="mt-1 max-h-56 overflow-auto rounded-lg border border-hairline bg-obsidian p-3 font-mono text-[10px] text-zinc-200">
                      {JSON.stringify(guide.awsBucketPolicy, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* Albums & Direct BYO Bucket Upload / Presigned Delivery */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-hairline bg-white overflow-hidden lg:col-span-8">
                <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                  Studio Albums &amp; Presigned Bucket Delivery ({albums.length})
                </div>
                {albums.length === 0 ? (
                  <div className="p-8 text-center text-xs text-ash">
                    No albums created yet. Create an album on the right to upload
                    files directly into the client&apos;s bucket.
                  </div>
                ) : (
                  <div className="divide-y divide-hairline">
                    {albums.map((alb) => (
                      <div key={alb.id} className="px-5 py-4 space-y-3">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold text-obsidian">
                                {alb.shoot_code}
                              </span>
                              <StatusPill status={alb.status} />
                              <span className="rounded border border-hairline bg-paper px-1.5 py-0.5 font-mono text-[10px] text-ash">
                                {alb.delivery_mode} ({alb.ttl_seconds}s)
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-semibold text-obsidian">
                              {alb.title}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate">
                              Client: {alb.client_name} · {alb.asset_count} assets ·{" "}
                              {Number(alb.size_gb).toFixed(4)} GB · {alb.s3_key_prefix}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-hairline bg-paper px-3 py-1.5 font-mono text-[11px] font-medium text-obsidian hover:border-obsidian">
                              <Upload className="h-3.5 w-3.5" />
                              {uploading ? "Uploading..." : "Upload File"}
                              <input
                                type="file"
                                className="hidden"
                                disabled={uploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleFileUpload(alb.id, f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => loadAlbumAssets(alb.id)}
                              className="rounded-md border border-hairline px-3 py-1.5 font-mono text-[11px] text-ash hover:border-obsidian hover:text-obsidian"
                            >
                              Files
                            </button>
                            <button
                              type="button"
                              onClick={() => issueSignedPolicy(alb.id)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-obsidian bg-white px-3 py-1.5 font-mono text-[11px] font-semibold text-obsidian hover:bg-obsidian hover:text-white"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Sign Delivery URLs
                            </button>
                          </div>
                        </div>

                        {activeAlbumId === alb.id && (
                          <div className="rounded-lg border border-hairline bg-paper p-3">
                            <p className="font-mono text-[10px] uppercase text-slate">
                              Stored Objects in {alb.s3_key_prefix} ({albumAssets.length})
                            </p>
                            {albumAssets.length === 0 ? (
                              <p className="mt-1 text-xs text-ash">
                                No uploaded files recorded in this album yet.
                              </p>
                            ) : (
                              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                                {albumAssets.map((a) => (
                                  <li
                                    key={a.id}
                                    className="flex items-center justify-between"
                                  >
                                    <span className="truncate text-obsidian">
                                      {a.filename}
                                    </span>
                                    <span className="text-slate tabular-nums">
                                      {(Number(a.size_bytes) / 1024).toFixed(1)} KB
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={createAlbum}
                className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4"
              >
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-obsidian">
                  <Plus className="h-4 w-4" /> Create Album Prefix
                </h3>
                <input
                  required
                  placeholder="Album Title"
                  value={newAlbum.title}
                  onChange={(e) =>
                    setNewAlbum({ ...newAlbum, title: e.target.value })
                  }
                  className="w-full rounded-md border border-mist px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Client / Agency Name"
                  value={newAlbum.clientName}
                  onChange={(e) =>
                    setNewAlbum({ ...newAlbum, clientName: e.target.value })
                  }
                  className="w-full rounded-md border border-mist px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newAlbum.deliveryMode}
                    onChange={(e) =>
                      setNewAlbum({ ...newAlbum, deliveryMode: e.target.value })
                    }
                    className="rounded-md border border-mist bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="SIGNED_URL">Presigned URL</option>
                    <option value="SIGNED_COOKIE">Signed Cookie</option>
                  </select>
                  <input
                    type="number"
                    placeholder="TTL (sec)"
                    value={newAlbum.ttlSeconds}
                    onChange={(e) =>
                      setNewAlbum({ ...newAlbum, ttlSeconds: e.target.value })
                    }
                    className="rounded-md border border-mist px-2.5 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-md bg-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Create Album Record
                </button>
              </form>
            </div>

            {signedPreview && (
              <div className="rounded-xl border border-obsidian bg-obsidian p-6 text-white font-mono text-xs space-y-2">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="inline-flex items-center gap-2">
                    <RazorbillLogo
                      surface="dark"
                      variant="mark"
                      className="h-5 w-auto"
                      alt="Razorbill Signed Delivery"
                    />
                    {signedPreview.provider ?? "STORAGE"} PRESIGNED{" "}
                    {signedPreview.mode}
                  </span>
                  <span>EXPIRES: {signedPreview.expiresAtIso}</span>
                </div>
                <p className="text-zinc-300">
                  Origin Bucket: {signedPreview.originBucket}
                </p>
                {signedPreview.signedAssets &&
                signedPreview.signedAssets.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {signedPreview.signedAssets.map((item) => (
                      <a
                        key={item.objectKey}
                        href={item.signedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block break-all rounded bg-charcoal p-2.5 text-white hover:bg-graphite"
                      >
                        {item.objectKey} → {item.signedUrl}
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="break-all rounded bg-charcoal p-3 text-white">
                    {signedPreview.edgeEndpoint}
                  </p>
                )}
              </div>
            )}

            {/* Tenant-Scoped Users & Permissions Matrix */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-hairline bg-white overflow-hidden lg:col-span-8">
                <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                  Studio Users &amp; Fine-Grained Permissions ({users.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-hairline bg-paper font-mono text-[10px] uppercase text-slate">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Permissions (Click to Toggle)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-obsidian">
                              {u.full_name}
                            </p>
                            <p className="font-mono text-[11px] text-slate">
                              {u.email}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[10px] text-ash">
                            {u.role}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  ["can_upload", "Upload"],
                                  ["can_publish_albums", "Publish"],
                                  ["can_invite_clients", "Invite"],
                                  ["can_download_originals", "RAW"],
                                  ["can_manage_billing", "Billing"],
                                ] as Array<[keyof TenantUserPermissions, string]>
                              ).map(([permKey, label]) => {
                                const enabled = Boolean(u.permissions?.[permKey]);
                                return (
                                  <button
                                    key={permKey}
                                    type="button"
                                    onClick={() => togglePermission(u, permKey)}
                                    className={`rounded border px-2 py-0.5 font-mono text-[10px] transition ${
                                      enabled
                                        ? "border-obsidian bg-obsidian text-white"
                                        : "border-mist bg-white text-slate"
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form
                onSubmit={addTenantUser}
                className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4"
              >
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-obsidian">
                  <Plus className="h-4 w-4" /> Add Scoped Studio User
                </h3>
                <input
                  required
                  placeholder="Full Name"
                  value={newUser.fullName}
                  onChange={(e) =>
                    setNewUser({ ...newUser, fullName: e.target.value })
                  }
                  className="w-full rounded-md border border-mist px-3 py-2 text-xs"
                />
                <input
                  required
                  type="email"
                  placeholder="Email Address"
                  value={newUser.email}
                  onChange={(e) =>
                    setNewUser({ ...newUser, email: e.target.value })
                  }
                  className="w-full rounded-md border border-mist px-3 py-2 text-xs"
                />
                <select
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                  className="w-full rounded-md border border-mist bg-white px-3 py-2 text-xs"
                >
                  <option value="STUDIO_OWNER">STUDIO_OWNER</option>
                  <option value="STUDIO_PRODUCER">STUDIO_PRODUCER</option>
                  <option value="RETOUCHER">RETOUCHER</option>
                  <option value="CLIENT_CONCIERGE">CLIENT_CONCIERGE</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-md bg-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Assign Tenant User
                </button>
              </form>
            </div>

            {/* Branding, Quotas & Lifecycle */}
            <div className="grid gap-6 md:grid-cols-2">
              <form
                onSubmit={saveBranding}
                className="rounded-xl border border-hairline bg-white p-6 space-y-4"
              >
                <h3 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                  Studio Custom Branding &amp; Hostname
                </h3>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-slate">
                    Custom Studio Domain
                  </label>
                  <input
                    value={customDomainDraft}
                    onChange={(e) => setCustomDomainDraft(e.target.value)}
                    className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-slate">
                    Brand Shell Theme Reference
                  </label>
                  <input
                    value={brandThemeDraft}
                    onChange={(e) => setBrandThemeDraft(e.target.value)}
                    className="mt-1 w-full rounded-md border border-mist px-3 py-2 font-mono text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-md bg-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Save Branding Config
                </button>
              </form>

              <div className="rounded-xl border border-hairline bg-white p-6 space-y-4">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                  Quota Governance &amp; Lifecycle Controls
                </h3>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={quotaGb}
                    onChange={(e) => setQuotaGb(e.target.value)}
                    className="w-40 rounded-md border border-mist px-3 py-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => runLifecycleAction("UPDATE_QUOTA")}
                    className="rounded-md border border-obsidian px-4 py-2 font-mono text-xs font-semibold text-obsidian hover:bg-alabaster"
                  >
                    Update GB Quota
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-hairline pt-4">
                  {tenant.status !== "SUSPENDED" ? (
                    <button
                      type="button"
                      onClick={() => runLifecycleAction("SUSPEND")}
                      className="rounded-md border border-obsidian bg-white px-3.5 py-2 font-mono text-xs font-semibold text-obsidian hover:bg-obsidian hover:text-white"
                    >
                      Suspend Tenant APIs
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => runLifecycleAction("ACTIVATE")}
                      className="rounded-md bg-obsidian px-3.5 py-2 font-mono text-xs font-semibold text-white"
                    >
                      Restore Active Status
                    </button>
                  )}

                  {tenant.status !== "PENDING_DELETION" ? (
                    <button
                      type="button"
                      onClick={() => deleteTenantWorkflow(false)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-mist bg-alabaster px-3.5 py-2 font-mono text-xs text-charcoal hover:border-obsidian"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Schedule Deletion
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => runLifecycleAction("RESTORE_ACTIVE")}
                        className="rounded-md border border-obsidian px-3.5 py-2 font-mono text-xs font-semibold"
                      >
                        Cancel Deletion &amp; Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTenantWorkflow(true)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-3.5 py-2 font-mono text-xs font-semibold text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Confirm Permanent Purge
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Tenant-Scoped Audit Trail */}
            <div className="rounded-xl border border-hairline bg-white overflow-hidden">
              <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                Tenant Security &amp; Operations Audit Trail
              </div>
              <div className="divide-y divide-hairline">
                {audits.map((aud) => (
                  <div
                    key={aud.id}
                    className="flex flex-col justify-between gap-2 px-5 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={aud.outcome} />
                        <span className="font-mono font-semibold text-obsidian">
                          {aud.action}
                        </span>
                        <span className="font-mono text-[10px] text-slate">
                          by {aud.actor_id} ({aud.actor_role})
                        </span>
                      </div>
                      <p className="mt-1 text-ash">{aud.details}</p>
                    </div>
                    <span className="font-mono text-[10px] text-slate">
                      {new Date(aud.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </InternalShell>
  );
}
