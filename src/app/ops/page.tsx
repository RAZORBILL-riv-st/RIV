"use client";

import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { StatusPill } from "@/components/StatusPill";
import type { LeadRecord, LeadStage } from "@/lib/types";
import { sanitizeHttpUrl } from "@/lib/validation";

const LEAD_STAGES: LeadStage[] = [
  "NEW",
  "DISCOVERY_SCHEDULED",
  "SCOPING",
  "PROPOSAL_SENT",
  "CONVERTED",
  "ARCHIVED",
];

export default function OpsLeadsPage() {
  const { authFetch, identity } = useRazorbillAuth();
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;
  const [notesDraft, setNotesDraft] = useState("");
  const [stageDraft, setStageDraft] = useState<LeadStage>("NEW");
  const [storageDraft, setStorageDraft] = useState("5");
  const [trafficDraft, setTrafficDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [newLead, setNewLead] = useState({
    studioName: "",
    contactName: "",
    contactEmail: "",
    currentWebsiteUrl: "",
    studioSize: "10-20 Photographers",
    expectedMonthlyTraffic: "80,000 gallery views/mo",
    estimatedStorageTb: "10",
    preferredSlot: "Thu · 15:00 UTC",
    discoveryNotes: "",
  });

  const loadData = useCallback(
    async (preferredId?: string) => {
      setLoading(true);
      setAuthError(null);
      try {
        const res = await authFetch("/api/ops/overview");
        const data = await res.json();
        if (!res.ok) {
          setAuthError(`${data.error}: ${data.message}`);
          setLeads([]);
          return;
        }
        const rows: LeadRecord[] = data.leads || [];
        setLeads(rows);
        if (rows.length > 0) {
          const targetId = preferredId ?? selectedIdRef.current;
          const current = rows.find((l) => l.id === targetId) ?? rows[0];
          setSelectedId(current.id);
          setNotesDraft(current.discovery_notes || "");
          setStageDraft(current.stage);
          setStorageDraft(String(current.estimated_storage_tb));
          setTrafficDraft(current.expected_monthly_traffic);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : "Failed to load leads");
      } finally {
        setLoading(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    if (identity?.id) {
      loadData();
    }
  }, [loadData, identity?.id]);

  const selectedLead = leads.find((l) => l.id === selectedId) ?? null;

  function selectLead(lead: LeadRecord) {
    setSelectedId(lead.id);
    setNotesDraft(lead.discovery_notes || "");
    setStageDraft(lead.stage);
    setStorageDraft(String(lead.estimated_storage_tb));
    setTrafficDraft(lead.expected_monthly_traffic);
    setBanner(null);
  }

  async function saveLeadUpdate() {
    if (!selectedLead) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/ops/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage: stageDraft,
          discoveryNotes: notesDraft,
          estimatedStorageTb: Number(storageDraft) || selectedLead.estimated_storage_tb,
          expectedMonthlyTraffic: trafficDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Update failed");
      setBanner(`Saved discovery notes & stage for ${selectedLead.studio_name}.`);
      await loadData();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function convertToProject() {
    if (!selectedLead) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/ops/leads/${selectedLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CONVERT_TO_PROJECT",
          contractValueUsd: Math.max(
            18000,
            Math.round(Number(storageDraft || 6) * 2600)
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Conversion failed");
      setBanner(
        `Converted ${selectedLead.studio_name} into scoped delivery project (${data.project?.id}).`
      );
      await loadData();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Conversion failed");
    } finally {
      setSaving(false);
    }
  }

  async function createInternalLead(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch("/api/ops/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newLead,
          estimatedStorageTb: Number(newLead.estimatedStorageTb) || 8,
          sourceChannel: "DIRECT_REFERRAL",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to add lead");
      setShowCreate(false);
      setNewLead({
        studioName: "",
        contactName: "",
        contactEmail: "",
        currentWebsiteUrl: "",
        studioSize: "10-20 Photographers",
        expectedMonthlyTraffic: "80,000 gallery views/mo",
        estimatedStorageTb: "10",
        preferredSlot: "Thu · 15:00 UTC",
        discoveryNotes: "",
      });
      setBanner(`Added ${data.lead?.studio_name} to CRM.`);
      await loadData(data.lead?.id);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  const totalTb = leads.reduce(
    (sum, l) => sum + Number(l.estimated_storage_tb || 0),
    0
  );

  return (
    <InternalShell
      systemBadge="RIV SignIn / SignUp — Track incoming studio leads & discovery notes"
      systemTitle="Leads & Consultations"
    >
      {authError ? (
        <div className="rounded-xl border-2 border-obsidian bg-white p-8 shadow-card">
          <div className="flex items-start gap-4">
            <ShieldAlert className="h-7 w-7 shrink-0 text-obsidian" />
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-slate">
                403 Tenant-Aware Authorization Boundary Triggered
              </span>
              <h2 className="mt-1 text-xl font-semibold text-obsidian">
                Access Denied to Razorbill Internal Operations CRM
              </h2>
              <p className="mt-2 font-mono text-xs text-ash">{authError}</p>
              <p className="mt-3 text-sm text-charcoal">
                Sign in via{" "}
                <Link href="/riv-login" className="underline font-medium">
                  RIV Login
                </Link>{" "}
                as a <em>Razorbill Super Admin</em> or{" "}
                <em>Ops Delivery Manager</em> to inspect internal studio leads
                and financial operations.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-hairline bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Total Captured Leads
              </span>
              <p className="mt-2 font-mono text-3xl font-semibold text-obsidian tabular-nums">
                {leads.length}
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Scoping / Discovery Active
              </span>
              <p className="mt-2 font-mono text-3xl font-semibold text-obsidian tabular-nums">
                {
                  leads.filter(
                    (l) => l.stage !== "CONVERTED" && l.stage !== "ARCHIVED"
                  ).length
                }
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Pipeline Storage Demand
              </span>
              <p className="mt-2 font-mono text-3xl font-semibold text-obsidian tabular-nums">
                {totalTb.toFixed(1)} TB
              </p>
            </div>
            <div className="rounded-xl border border-obsidian bg-obsidian p-5 text-white">
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                Converted Projects
              </span>
              <div className="mt-2 flex items-baseline justify-between">
                <p className="font-mono text-3xl font-semibold tabular-nums">
                  {leads.filter((l) => l.stage === "CONVERTED").length}
                </p>
                <Link
                  href="/ops/projects"
                  className="inline-flex items-center gap-1 font-mono text-xs text-zinc-300 hover:text-white"
                >
                  Open Pipeline <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreate((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-md bg-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-charcoal"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Studio Lead
              </button>
              <button
                type="button"
                onClick={() => loadData()}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-white px-3 py-2 text-xs font-medium text-obsidian hover:bg-alabaster"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
            {banner && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-md border border-obsidian bg-white px-3 py-1.5 font-mono text-xs text-obsidian"
              >
                {banner}
              </div>
            )}
          </div>

          {showCreate && (
            <form
              onSubmit={createInternalLead}
              className="rounded-xl border border-obsidian bg-white p-6 shadow-card space-y-4"
            >
              <h3 className="text-sm font-semibold uppercase tracking-wider text-obsidian">
                New Studio Discovery Record
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <input
                  required
                  placeholder="Studio Name *"
                  value={newLead.studioName}
                  onChange={(e) =>
                    setNewLead({ ...newLead, studioName: e.target.value })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Primary Contact *"
                  value={newLead.contactName}
                  onChange={(e) =>
                    setNewLead({ ...newLead, contactName: e.target.value })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Email *"
                  value={newLead.contactEmail}
                  onChange={(e) =>
                    setNewLead({ ...newLead, contactEmail: e.target.value })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
                <input
                  placeholder="Current Website URL"
                  value={newLead.currentWebsiteUrl}
                  onChange={(e) =>
                    setNewLead({ ...newLead, currentWebsiteUrl: e.target.value })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
                <input
                  placeholder="Expected Monthly Traffic"
                  value={newLead.expectedMonthlyTraffic}
                  onChange={(e) =>
                    setNewLead({
                      ...newLead,
                      expectedMonthlyTraffic: e.target.value,
                    })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Estimated Storage (TB)"
                  value={newLead.estimatedStorageTb}
                  onChange={(e) =>
                    setNewLead({
                      ...newLead,
                      estimatedStorageTb: e.target.value,
                    })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Initial discovery notes..."
                value={newLead.discoveryNotes}
                onChange={(e) =>
                  setNewLead({ ...newLead, discoveryNotes: e.target.value })
                }
                className="w-full rounded-md border border-mist px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Save to PostgreSQL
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

          {/* Split Master / Detail Layout */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Lead List */}
            <div className="rounded-xl border border-hairline bg-white overflow-hidden lg:col-span-7">
              <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                Studio Enquiries &amp; Consultations ({leads.length})
              </div>
              {loading ? (
                <div className="p-8 font-mono text-xs text-slate">
                  Loading PostgreSQL CRM records...
                </div>
              ) : (
                <div className="divide-y divide-hairline">
                  {leads.map((lead) => {
                    const active = selectedLead?.id === lead.id;
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => selectLead(lead)}
                        className={`w-full px-5 py-4 text-left transition ${
                          active
                            ? "bg-obsidian text-white"
                            : "bg-white hover:bg-paper"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {lead.studio_name}
                            </p>
                            <p
                              className={`mt-0.5 text-xs ${
                                active ? "text-zinc-300" : "text-ash"
                              }`}
                            >
                              {lead.contact_name} · {lead.contact_email}
                            </p>
                          </div>
                          <StatusPill status={lead.stage} />
                        </div>
                        <div
                          className={`mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] ${
                            active ? "text-zinc-400" : "text-slate"
                          }`}
                        >
                          <span>{lead.estimated_storage_tb} TB est.</span>
                          <span>{lead.expected_monthly_traffic}</span>
                          <span>Slot: {lead.preferred_slot || "TBD"}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Lead Inspector & Discovery Call Notes */}
            <div className="lg:col-span-5">
              {selectedLead ? (
                <div className="rounded-xl border border-hairline bg-white p-6 shadow-card space-y-5">
                  <div className="flex items-start justify-between gap-2 border-b border-hairline pb-4">
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                        {selectedLead.id} · {selectedLead.source_channel}
                      </span>
                      <h2 className="mt-1 text-xl font-semibold text-obsidian">
                        {selectedLead.studio_name}
                      </h2>
                      {(() => {
                        const safeHref = sanitizeHttpUrl(
                          selectedLead.current_website_url
                        );
                        if (!safeHref) return null;
                        return (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-ash hover:text-obsidian"
                          >
                            {safeHref}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        );
                      })()}
                    </div>
                    <StatusPill status={selectedLead.stage} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg border border-hairline bg-paper p-3">
                      <span className="font-mono text-[10px] uppercase text-slate">
                        Studio Size
                      </span>
                      <p className="mt-1 font-medium text-obsidian">
                        {selectedLead.studio_size}
                      </p>
                    </div>
                    <div className="rounded-lg border border-hairline bg-paper p-3">
                      <span className="font-mono text-[10px] uppercase text-slate">
                        Consultation Slot
                      </span>
                      <p className="mt-1 font-medium text-obsidian">
                        {selectedLead.preferred_slot || "Pending"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="ops-lead-stage"
                        className="block font-mono text-[10px] uppercase tracking-wider text-ash"
                      >
                        Pipeline Stage
                      </label>
                      <select
                        id="ops-lead-stage"
                        value={stageDraft}
                        onChange={(e) =>
                          setStageDraft(e.target.value as LeadStage)
                        }
                        className="mt-1 w-full rounded-md border border-mist bg-white px-2.5 py-2 text-xs font-medium text-obsidian"
                      >
                        {LEAD_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="ops-lead-storage"
                        className="block font-mono text-[10px] uppercase tracking-wider text-ash"
                      >
                        Projected Storage (TB)
                      </label>
                      <input
                        id="ops-lead-storage"
                        type="number"
                        step="0.5"
                        value={storageDraft}
                        onChange={(e) => setStorageDraft(e.target.value)}
                        className="mt-1 w-full rounded-md border border-mist px-2.5 py-2 text-xs text-obsidian"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ops-lead-traffic"
                      className="block font-mono text-[10px] uppercase tracking-wider text-ash"
                    >
                      Expected Gallery Traffic
                    </label>
                    <input
                      id="ops-lead-traffic"
                      type="text"
                      value={trafficDraft}
                      onChange={(e) => setTrafficDraft(e.target.value)}
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 text-xs text-obsidian"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ops-lead-notes"
                      className="block font-mono text-[10px] uppercase tracking-wider text-ash"
                    >
                      Discovery Call Notes
                    </label>
                    <textarea
                      id="ops-lead-notes"
                      rows={5}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      className="mt-1 w-full rounded-md border border-mist px-3 py-2 text-xs leading-relaxed text-obsidian"
                    />
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={saveLeadUpdate}
                      className="w-full rounded-md bg-obsidian px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-charcoal disabled:opacity-50"
                    >
                      Save Discovery Updates
                    </button>
                    {selectedLead.stage !== "CONVERTED" && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={convertToProject}
                        className="w-full rounded-md border border-obsidian bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-obsidian hover:bg-alabaster disabled:opacity-50"
                      >
                        Convert to Scoped Delivery Project →
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </InternalShell>
  );
}

