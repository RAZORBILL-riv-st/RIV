"use client";

import Link from "next/link";
import { ArrowUpRight, Check, Server, ShieldAlert } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { StatusPill } from "@/components/StatusPill";
import type { ProjectRecord, ProjectStage } from "@/lib/types";

const STAGES: Array<{ key: ProjectStage; label: string }> = [
  { key: "PROPOSAL_GENERATION", label: "Proposal Gen" },
  { key: "CUSTOM_SCOPING", label: "Custom Scoping" },
  { key: "INITIAL_PAYMENT", label: "Initial Payment" },
  { key: "BRAND_ASSET_COLLECTION", label: "Brand Assets" },
  { key: "INFRA_CONFIGURATION", label: "Infra Config" },
  { key: "CLIENT_SIGN_OFF", label: "Client Sign-off" },
  { key: "LAUNCHED", label: "Launch" },
];

export default function OpsProjectsPage() {
  const { authFetch, identity } = useRazorbillAuth();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setAuthError(null);
    const res = await authFetch("/api/ops/overview");
    const data = await res.json();
    if (!res.ok) {
      setAuthError(`${data.error}: ${data.message}`);
      setProjects([]);
      return;
    }
    setProjects(data.projects || []);
  }, [authFetch]);

  useEffect(() => {
    if (identity?.id) {
      loadProjects();
    }
  }, [loadProjects, identity?.id]);

  async function updateStage(projectId: string, stage: ProjectStage) {
    setBusyId(projectId);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/ops/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentStage: stage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed");
      setFeedback(`Updated stage to ${stage}.`);
      await loadProjects();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error updating stage");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFlag(
    project: ProjectRecord,
    field:
      | "depositPaid"
      | "brandAssetsReceived"
      | "infraConfigured"
      | "clientSignedOff",
    currentVal: boolean
  ) {
    setBusyId(project.id);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/ops/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: !currentVal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Toggle failed");
      setFeedback(`Updated milestone gate on ${project.studio_name}.`);
      await loadProjects();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error toggling flag");
    } finally {
      setBusyId(null);
    }
  }

  async function provisionTenant(project: ProjectRecord) {
    setBusyId(project.id);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/ops/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "PROVISION_TENANT" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(`${data.error}: ${data.message}`);
      setFeedback(
        `Provisioned isolated tenant '${data.tenant?.studio_name}' (${data.tenant?.id}) in Central Platform Core.`
      );
      await loadProjects();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Provisioning denied or failed"
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <InternalShell
      systemBadge="RIV SignIn / SignUp — Move studios from scoping to launch"
      systemTitle="Project Delivery Stages"
    >
      {authError ? (
        <div className="rounded-xl border-2 border-obsidian bg-white p-8">
          <div className="flex items-start gap-4">
            <ShieldAlert className="h-7 w-7 text-obsidian" />
            <div>
              <h2 className="text-lg font-semibold">
                Restricted to Razorbill Internal Operations
              </h2>
              <p className="mt-1 font-mono text-xs text-ash">{authError}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-obsidian bg-white px-4 py-3 font-mono text-xs text-obsidian shadow-card"
            >
              {feedback}
            </div>
          )}

          <div className="space-y-5">
            {projects.map((project) => {
              const currentIdx = STAGES.findIndex(
                (s) => s.key === project.current_stage
              );
              const netMargin =
                Number(project.contract_value_usd) -
                Number(project.estimated_expenses_usd);
              const splitPct = Number(project.partner_split_pct || 50);
              const partnerEach = (netMargin * (splitPct / 100)).toFixed(0);

              return (
                <div
                  key={project.id}
                  className="rounded-xl border border-hairline bg-white p-6 shadow-card"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-5 lg:flex-row lg:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs text-slate">
                          {project.id}
                        </span>
                        <StatusPill status={project.current_stage} />
                        {project.tenant_id && (
                          <Link
                            href={`/platform/tenants/${project.tenant_id}`}
                            className="inline-flex items-center gap-1 rounded border border-obsidian bg-alabaster px-2 py-0.5 font-mono text-[10px] font-semibold text-obsidian hover:bg-obsidian hover:text-white"
                          >
                            TENANT: {project.tenant_id}
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                      <h2 className="mt-2 text-xl font-semibold text-obsidian">
                        {project.studio_name} — {project.project_title}
                      </h2>
                      <p className="mt-1.5 max-w-3xl text-sm text-ash">
                        {project.scope_summary}
                      </p>
                    </div>

                    <div className="grid shrink-0 grid-cols-3 gap-4 rounded-lg border border-hairline bg-paper p-3.5 font-mono text-xs">
                      <div>
                        <span className="text-[10px] text-slate">VALUE</span>
                        <p className="mt-0.5 font-semibold text-obsidian tabular-nums">
                          ${Number(project.contract_value_usd).toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate">EST. COST</span>
                        <p className="mt-0.5 font-semibold text-ash tabular-nums">
                          ${Number(project.estimated_expenses_usd).toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate">
                          50/50 SPLIT
                        </span>
                        <p className="mt-0.5 font-semibold text-obsidian tabular-nums">
                          ${Number(partnerEach).toLocaleString()} ea
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 7-Stage Pipeline Stepper */}
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate">
                      <span>Click any milestone stage to transition</span>
                      <span>Target Launch: {project.target_launch_date}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                      {STAGES.map((st, idx) => {
                        const completed = idx < currentIdx || project.current_stage === "LAUNCHED";
                        const active = st.key === project.current_stage;
                        return (
                          <button
                            key={st.key}
                            type="button"
                            disabled={busyId === project.id}
                            onClick={() => updateStage(project.id, st.key)}
                            className={`flex items-center justify-between rounded-md border px-2.5 py-2 text-left font-mono text-[11px] transition ${
                              active
                                ? "border-obsidian bg-obsidian font-semibold text-white"
                                : completed
                                  ? "border-obsidian bg-alabaster text-obsidian"
                                  : "border-hairline bg-white text-slate hover:border-ash"
                            }`}
                          >
                            <span className="truncate">{st.label}</span>
                            {completed && !active && (
                              <Check className="h-3 w-3 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Milestone Gate Checkboxes + Provision Handoff */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4">
                    <div className="flex flex-wrap gap-2">
                      {[
                        {
                          key: "depositPaid" as const,
                          label: "Initial Payment Paid",
                          val: project.deposit_paid,
                        },
                        {
                          key: "brandAssetsReceived" as const,
                          label: "Brand Assets Collected",
                          val: project.brand_assets_received,
                        },
                        {
                          key: "infraConfigured" as const,
                          label: "S3/CF Configured",
                          val: project.infra_configured,
                        },
                        {
                          key: "clientSignedOff" as const,
                          label: "Client Sign-off",
                          val: project.client_signed_off,
                        },
                      ].map((gate) => (
                        <button
                          key={gate.key}
                          type="button"
                          disabled={busyId === project.id}
                          onClick={() => toggleFlag(project, gate.key, gate.val)}
                          className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-[11px] transition ${
                            gate.val
                              ? "border-obsidian bg-obsidian text-white"
                              : "border-mist bg-white text-ash hover:border-obsidian"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-sm border ${
                              gate.val
                                ? "border-white bg-white"
                                : "border-ash bg-transparent"
                            }`}
                          />
                          {gate.label}
                        </button>
                      ))}
                    </div>

                    {!project.tenant_id && (
                      <button
                        type="button"
                        disabled={busyId === project.id}
                        onClick={() => provisionTenant(project)}
                        className="inline-flex items-center gap-2 rounded-md border border-obsidian bg-white px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-obsidian transition hover:bg-obsidian hover:text-white disabled:opacity-50"
                      >
                        <Server className="h-3.5 w-3.5" />
                        Provision Tenant in Platform Core
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </InternalShell>
  );
}

