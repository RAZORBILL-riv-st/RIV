"use client";

import {
  CheckCircle2,
  DatabaseBackup,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { StatusPill } from "@/components/StatusPill";
import type {
  AuditLogRecord,
  BackupSnapshotRecord,
  ErrorEventRecord,
  TenantRecord,
} from "@/lib/types";

export default function PlatformMonitoringPage() {
  const { authFetch, identity } = useRazorbillAuth();
  const [tenants, setTenants] = useState<TenantRecord[]>([]);
  const [audits, setAudits] = useState<AuditLogRecord[]>([]);
  const [backups, setBackups] = useState<BackupSnapshotRecord[]>([]);
  const [errors, setErrors] = useState<ErrorEventRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [backupTenantId, setBackupTenantId] = useState("");
  const [backupScope, setBackupScope] = useState("TENANT_FULL");

  const loadMonitoring = useCallback(async () => {
    setAuthError(null);
    try {
      const res = await authFetch("/api/platform/monitoring");
      const data = await res.json();
      if (!res.ok) {
        setAuthError(`${data.error}: ${data.message}`);
        return;
      }
      const nextTenants: TenantRecord[] = data.tenants || [];
      setTenants(nextTenants);
      setBackupTenantId((prev) =>
        nextTenants.some((t) => t.id === prev) ? prev : (nextTenants[0]?.id ?? "")
      );
      setAudits(data.audits || []);
      setBackups(data.backups || []);
      setErrors(data.errors || []);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to load monitoring data.");
    }
  }, [authFetch]);

  useEffect(() => {
    if (identity?.id) {
      loadMonitoring();
    }
  }, [loadMonitoring, identity?.id]);

  async function triggerBackup() {
    if (!backupTenantId) {
      setBanner("Select a studio tenant before creating a snapshot.");
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/platform/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TRIGGER_BACKUP",
          tenantId: backupTenantId,
          snapshotScope: backupScope,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(`BLOCKED (${res.status}): ${data.message}`);
        return;
      }
      setBanner(
        `Created verified snapshot ${data.snapshot?.id} (${data.snapshot?.snapshot_scope}).`
      );
      await loadMonitoring();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Backup failed");
    } finally {
      setBusy(false);
    }
  }

  async function restoreSnapshot(snapshotId: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/platform/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESTORE_SNAPSHOT", snapshotId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(`BLOCKED (${res.status}): ${data.message}`);
        return;
      }
      setBanner(`Snapshot ${snapshotId} restored and verified in audit log.`);
      await loadMonitoring();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setBusy(false);
    }
  }

  async function resolveError(errorId: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/platform/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESOLVE_ERROR", errorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(`BLOCKED (${res.status}): ${data.message}`);
        return;
      }
      setBanner(`Resolved error event ${errorId}.`);
      await loadMonitoring();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Resolve failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <InternalShell
      systemBadge="Platform Core — Monitor storage usage, backups, errors & activity"
      systemTitle="Health, Backups & Logs"
    >
      {authError ? (
        <div className="rounded-xl border-2 border-obsidian bg-white p-8">
          <div className="flex items-start gap-4">
            <ShieldAlert className="h-7 w-7 text-obsidian" />
            <div>
              <h2 className="text-lg font-semibold">
                Global Telemetry Restricted to Razorbill Operators
              </h2>
              <p className="mt-1 font-mono text-xs text-ash">{authError}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            {banner ? (
              <div className="rounded-md border border-obsidian bg-white px-4 py-2 font-mono text-xs text-obsidian">
                {banner}
              </div>
            ) : (
              <div className="font-mono text-xs text-ash">
                Real-time PostgreSQL &amp; S3/CloudFront governance console
              </div>
            )}
            <button
              type="button"
              onClick={loadMonitoring}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-white px-3 py-1.5 text-xs hover:bg-alabaster"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Telemetry
            </button>
          </div>

          {/* Per-Tenant Storage Usage Matrix */}
          <div className="rounded-xl border border-hairline bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
              Storage &amp; CloudFront Egress Tracking per Tenant
            </h2>
            <div className="mt-4 space-y-4">
              {tenants.map((t) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (Number(t.storage_used_gb) /
                      Math.max(1, t.storage_quota_gb)) *
                      100
                  )
                );
                return (
                  <div key={t.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-obsidian">
                          {t.studio_name}
                        </span>
                        <StatusPill status={t.status} />
                        <span className="font-mono text-[10px] text-slate">
                          {t.s3_bucket_name}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-obsidian tabular-nums">
                        {Number(t.storage_used_gb).toFixed(1)} /{" "}
                        {t.storage_quota_gb} GB ({pct}%) · Egress{" "}
                        {t.bandwidth_used_tb}/{t.bandwidth_quota_tb} TB
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-alabaster">
                      <div
                        className="h-full bg-obsidian"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Backup & Restore Controls + Error Reporting */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-hairline bg-white p-6 space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                  Backup &amp; Restore Controls
                </h2>
                <DatabaseBackup className="h-4 w-4 text-obsidian" />
              </div>

              <div className="flex flex-wrap gap-2 rounded-lg border border-hairline bg-paper p-3">
                <select
                  aria-label="Select studio for backup snapshot"
                  value={backupTenantId}
                  onChange={(e) => setBackupTenantId(e.target.value)}
                  className="flex-1 rounded border border-mist bg-white px-2.5 py-1.5 text-xs"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.studio_name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Backup snapshot scope"
                  value={backupScope}
                  onChange={(e) => setBackupScope(e.target.value)}
                  className="rounded border border-mist bg-white px-2.5 py-1.5 font-mono text-xs"
                >
                  <option value="TENANT_FULL">TENANT_FULL</option>
                  <option value="PG_METADATA_ONLY">PG_METADATA_ONLY</option>
                  <option value="S3_MANIFEST">S3_MANIFEST</option>
                </select>
                <button
                  type="button"
                  disabled={busy || !backupTenantId}
                  onClick={triggerBackup}
                  className="rounded bg-obsidian px-3.5 py-1.5 font-mono text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-50"
                >
                  Create Snapshot
                </button>
              </div>

              <div className="divide-y divide-hairline">
                {backups.map((bkp) => (
                  <div
                    key={bkp.id}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-obsidian">
                          {bkp.id}
                        </span>
                        <StatusPill status={bkp.status} />
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-ash">
                        {bkp.tenant_id} · {bkp.snapshot_scope} ·{" "}
                        {Number(bkp.size_gb).toFixed(2)} GB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreSnapshot(bkp.id)}
                      className="inline-flex items-center gap-1 rounded border border-obsidian px-2.5 py-1 font-mono text-[11px] font-medium text-obsidian hover:bg-obsidian hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-hairline bg-white p-6 space-y-4 lg:col-span-6">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                Error &amp; Security Telemetry Feed
              </h2>
              <div className="divide-y divide-hairline">
                {errors.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill status={ev.severity} />
                        <span className="font-mono font-semibold text-obsidian">
                          {ev.error_code}
                        </span>
                        <span className="font-mono text-[10px] text-slate">
                          {ev.service}
                        </span>
                      </div>
                      <p className="mt-1 text-ash">{ev.message}</p>
                    </div>
                    {ev.resolved ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-slate">
                        <CheckCircle2 className="h-3.5 w-3.5 text-obsidian" />
                        RESOLVED
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => resolveError(ev.id)}
                        className="shrink-0 rounded border border-obsidian px-2.5 py-1 font-mono text-[10px] font-semibold text-obsidian hover:bg-obsidian hover:text-white"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Global Audit Log Stream */}
          <div className="rounded-xl border border-hairline bg-white overflow-hidden">
            <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
              Central Platform Audit Logs ({audits.length} recent events)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-hairline bg-paper font-mono text-[10px] uppercase text-slate">
                  <tr>
                    <th className="px-4 py-2.5">Outcome</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Actor / Role</th>
                    <th className="px-4 py-2.5">Tenant</th>
                    <th className="px-4 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {audits.map((a) => (
                    <tr key={a.id} className="hover:bg-paper">
                      <td className="px-4 py-2.5">
                        <StatusPill status={a.outcome} />
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-obsidian">
                        {a.action}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ash">
                        {a.actor_id} · {a.actor_role}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate">
                        {a.tenant_id || "global"}
                      </td>
                      <td className="px-4 py-2.5 text-ash">{a.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </InternalShell>
  );
}

