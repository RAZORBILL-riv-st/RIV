"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Cloud,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { TenantMatrix3D } from "@/components/Monochrome3D";
import { StatusPill } from "@/components/StatusPill";
import type { StorageProvider, TenantRecord } from "@/lib/types";

export default function PlatformCorePage() {
  const { authFetch, identity } = useRazorbillAuth();
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [isolationScope, setIsolationScope] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    studioName: "",
    customDomain: "",
    primaryContactEmail: "",
    storageProvider: "AWS_S3" as StorageProvider,
    s3BucketName: "",
    storageRegion: "us-east-1",
    storageEndpoint: "",
    storageQuotaGb: "5000",
    bandwidthQuotaTb: "10",
    billingTier: "CUSTOM_ENTERPRISE",
    monthlyRetainerUsd: "0",
  });

  const loadTenants = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await authFetch("/api/tenants");
      const data = await res.json();
      if (!res.ok) {
        setLoadError(`${data.error}: ${data.message}`);
        return;
      }
      setTenants(data.tenants || []);
      setIsolationScope(data.isolationScope || "");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load studio accounts.");
    }
  }, [authFetch]);

  useEffect(() => {
    if (identity?.id) {
      loadTenants();
    }
  }, [loadTenants, identity?.id]);

  async function provisionTenant(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          storageQuotaGb: Number(form.storageQuotaGb) || 2000,
          bandwidthQuotaTb: Number(form.bandwidthQuotaTb) || 5,
          monthlyRetainerUsd: Number(form.monthlyRetainerUsd) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(`BLOCKED (${res.status}): ${data.message}`);
        return;
      }
      setShowCreate(false);
      setForm({
        studioName: "",
        customDomain: "",
        primaryContactEmail: "",
        storageProvider: "AWS_S3",
        s3BucketName: "",
        storageRegion: "us-east-1",
        storageEndpoint: "",
        storageQuotaGb: "5000",
        bandwidthQuotaTb: "10",
        billingTier: "CUSTOM_ENTERPRISE",
        monthlyRetainerUsd: "0",
      });
      setBanner(
        `Created studio ID '${data.tenant?.id}' (External ID: ${data.tenant?.storage_external_id}). Open Manage Tenant to finish connecting AWS S3 or Cloudflare R2.`
      );
      await loadTenants();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to provision studio.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <InternalShell
      systemBadge="Platform Core — Client Studio IDs & BYO AWS S3 / Cloudflare R2 Connections"
      systemTitle="Studio Accounts"
    >
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-hairline bg-white p-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-obsidian" />
            <div>
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Active Session Scope
              </span>
              <p className="font-mono text-xs font-semibold text-obsidian">
                {isolationScope || "AUTHENTICATED"} · {identity?.label} ({identity?.role})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {identity?.role === "RAZORBILL_SUPER_ADMIN" && (
              <button
                type="button"
                onClick={() => setShowCreate((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-charcoal"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Studio Client ID
              </button>
            )}
            <button
              type="button"
              onClick={loadTenants}
              aria-label="Refresh studios"
              className="inline-flex items-center gap-1 rounded-md border border-hairline px-3 py-1.5 text-xs hover:bg-alabaster"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-obsidian bg-white px-4 py-3 font-mono text-xs text-obsidian"
          >
            {banner}
          </div>
        )}

        {showCreate && (
          <form
            onSubmit={provisionTenant}
            className="rounded-xl border border-obsidian bg-white p-6 shadow-card space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                Create Studio Client ID &amp; BYO Storage Profile
              </h2>
              <span className="font-mono text-[10px] text-slate">
                CLIENT OWNS THEIR AWS S3 / CLOUDFLARE R2 BUCKET
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <input
                required
                placeholder="Studio Name *"
                value={form.studioName}
                onChange={(e) =>
                  setForm({ ...form, studioName: e.target.value })
                }
                className="rounded-md border border-mist px-3 py-2 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Primary Owner Email *"
                value={form.primaryContactEmail}
                onChange={(e) =>
                  setForm({ ...form, primaryContactEmail: e.target.value })
                }
                className="rounded-md border border-mist px-3 py-2 text-sm"
              />
              <input
                placeholder="Client Website / Gallery Domain"
                value={form.customDomain}
                onChange={(e) =>
                  setForm({ ...form, customDomain: e.target.value })
                }
                className="rounded-md border border-mist px-3 py-2 text-sm"
              />
              <div>
                <label className="block font-mono text-[10px] uppercase text-slate">
                  Storage Provider
                </label>
                <select
                  value={form.storageProvider}
                  onChange={(e) => {
                    const provider = e.target.value as StorageProvider;
                    setForm({
                      ...form,
                      storageProvider: provider,
                      storageRegion: provider === "CLOUDFLARE_R2" ? "auto" : "us-east-1",
                    });
                  }}
                  className="mt-1 w-full rounded-md border border-mist bg-white px-3 py-2 text-sm"
                >
                  <option value="AWS_S3">AWS S3 (Client Account)</option>
                  <option value="CLOUDFLARE_R2">Cloudflare R2 (Client Account)</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-slate">
                  Client Bucket Name (Optional now)
                </label>
                <input
                  placeholder="e.g. client-studio-vault"
                  value={form.s3BucketName}
                  onChange={(e) =>
                    setForm({ ...form, s3BucketName: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-mist px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-slate">
                  Region
                </label>
                <input
                  placeholder="us-east-1 or auto"
                  value={form.storageRegion}
                  onChange={(e) =>
                    setForm({ ...form, storageRegion: e.target.value })
                  }
                  className="mt-1 w-full rounded-md border border-mist px-3 py-2 text-sm"
                />
              </div>
              {form.storageProvider === "CLOUDFLARE_R2" && (
                <div className="sm:col-span-3">
                  <label className="block font-mono text-[10px] uppercase text-slate">
                    Cloudflare R2 S3 Endpoint URL
                  </label>
                  <input
                    placeholder="https://<account_id>.r2.cloudflarestorage.com"
                    value={form.storageEndpoint}
                    onChange={(e) =>
                      setForm({ ...form, storageEndpoint: e.target.value })
                    }
                    className="mt-1 w-full rounded-md border border-mist px-3 py-2 text-sm font-mono"
                  />
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-obsidian px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-50"
              >
                {submitting ? "Generating..." : "Generate Studio Client ID"}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-md border border-hairline px-4 py-2 text-xs text-ash"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loadError && (
          <div className="rounded-lg border-2 border-obsidian bg-white px-4 py-3 font-mono text-xs text-obsidian">
            {loadError}
          </div>
        )}

        {tenants.length > 0 && <TenantMatrix3D tenants={tenants} />}

        {tenants.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-white p-10 text-center">
            <Cloud className="mx-auto h-7 w-7 text-slate" />
            <h2 className="mt-3 text-base font-semibold text-obsidian">
              No Studio Client Accounts Yet
            </h2>
            <p className="mt-1 text-xs text-ash">
              Create a Studio Client ID to generate an External ID and connect
              their own AWS S3 or Cloudflare R2 bucket.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {tenants.map((t) => {
              const pct = Math.min(
                100,
                Math.round(
                  (Number(t.storage_used_gb) / Math.max(1, t.storage_quota_gb)) *
                    100
                )
              );
              return (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl border border-hairline bg-white p-6 shadow-card transition hover:border-obsidian"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] text-slate">
                          {t.id} · {t.storage_provider}
                        </span>
                        <h3 className="mt-0.5 text-lg font-semibold text-obsidian">
                          {t.studio_name}
                        </h3>
                      </div>
                      <StatusPill status={t.status} />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-hairline bg-paper p-3 font-mono text-[11px]">
                      <div>
                        <span className="text-[10px] text-slate">CLIENT BUCKET</span>
                        <p className="truncate font-medium text-obsidian">
                          {t.s3_bucket_name || "Not connected"}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate">CONNECTION</span>
                        <p className="truncate font-medium text-obsidian">
                          {t.storage_connection_status}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate">CUSTOM DOMAIN</span>
                        <p className="truncate text-ash">{t.custom_domain}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate">EXTERNAL ID</span>
                        <p className="truncate text-obsidian">
                          {t.storage_external_id || "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="flex justify-between font-mono text-[11px]">
                        <span className="text-ash">Synced Bucket Usage</span>
                        <span className="font-semibold text-obsidian tabular-nums">
                          {Number(t.storage_used_gb).toFixed(2)} / {t.storage_quota_gb} GB ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-alabaster">
                        <div
                          className="h-full bg-obsidian"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-hairline pt-4">
                    <span className="font-mono text-[10px] text-slate">
                      REGION: {t.storage_region || "us-east-1"}
                    </span>
                    <Link
                      href={`/platform/tenants/${t.id}`}
                      className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-charcoal"
                    >
                      Configure Storage &amp; Albums
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </InternalShell>
  );
}
