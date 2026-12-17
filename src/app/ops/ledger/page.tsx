"use client";

import { Plus, ShieldAlert } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { InternalShell } from "@/components/InternalShell";
import { StatusPill } from "@/components/StatusPill";
import type { LedgerEntryRecord, SupportTicketRecord } from "@/lib/types";

export default function OpsLedgerPage() {
  const { authFetch, identity } = useRazorbillAuth();
  const [ledger, setLedger] = useState<LedgerEntryRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [summary, setSummary] = useState({
    totalContractValue: 0,
    totalEstimatedExpenses: 0,
    netProjectedMargin: 0,
    settledRevenue: 0,
    settledExpenses: 0,
    settledNet: 0,
  });
  const [splitPct, setSplitPct] = useState(50);
  const [authError, setAuthError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [newEntry, setNewEntry] = useState({
    studioName: "",
    entryType: "CONTRACT_REVENUE",
    description: "",
    amountUsd: "",
    status: "SETTLED",
  });

  const [newTicket, setNewTicket] = useState({
    studioName: "",
    subject: "",
    category: "DNS_CLOUDFRONT",
    priority: "NORMAL",
    assignee: "Maya Lin",
  });

  const loadAll = useCallback(async () => {
    setAuthError(null);
    try {
      const res = await authFetch("/api/ops/overview");
      const data = await res.json();
      if (!res.ok) {
        setAuthError(`${data.error}: ${data.message}`);
        return;
      }
      setLedger(data.ledger || []);
      setTickets(data.tickets || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Failed to load ledger.");
    }
  }, [authFetch]);

  useEffect(() => {
    if (identity?.id) {
      loadAll();
    }
  }, [loadAll, identity?.id]);

  async function addLedgerEntry(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/ops/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newEntry,
          amountUsd: Number(newEntry.amountUsd),
          partnerSplitPct: splitPct,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.message || "Failed to add ledger entry");
        return;
      }
      setNewEntry({
        studioName: "",
        entryType: "CONTRACT_REVENUE",
        description: "",
        amountUsd: "",
        status: "SETTLED",
      });
      setBanner("Recorded ledger entry and partner split.");
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to add ledger entry");
    } finally {
      setSubmitting(false);
    }
  }

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/ops/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newTicket),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.message || "Failed to open ticket");
        return;
      }
      setNewTicket({
        studioName: "",
        subject: "",
        category: "DNS_CLOUDFRONT",
        priority: "NORMAL",
        assignee: "Maya Lin",
      });
      setBanner(`Opened support ticket ${data.ticket?.id}.`);
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to open ticket");
    } finally {
      setSubmitting(false);
    }
  }

  async function updateTicketStatus(
    id: string,
    status: SupportTicketRecord["status"]
  ) {
    setBanner(null);
    try {
      const res = await authFetch("/api/ops/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.message || "Failed to update ticket status");
        return;
      }
      setBanner(`Updated ticket ${id} status to ${status}.`);
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to update ticket status");
    }
  }

  const partnerASettled = (summary.settledNet * splitPct) / 100;
  const partnerBSettled = summary.settledNet - partnerASettled;

  return (
    <InternalShell
      systemBadge="RIV SignIn / SignUp — Track revenue, costs, 50/50 split & support"
      systemTitle="Ledger & Support Desk"
    >
      {authError ? (
        <div className="rounded-xl border-2 border-obsidian bg-white p-8">
          <div className="flex items-start gap-4">
            <ShieldAlert className="h-7 w-7 text-obsidian" />
            <div>
              <h2 className="text-lg font-semibold">
                Internal Ledger Access Denied
              </h2>
              <p className="mt-1 font-mono text-xs text-ash">{authError}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {banner && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-obsidian bg-white px-4 py-2.5 font-mono text-xs text-obsidian"
            >
              {banner}
            </div>
          )}

          {/* Partner Profit-Sharing Summary */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-hairline bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Pipeline Contract Value
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold text-obsidian tabular-nums">
                ${summary.totalContractValue.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ash">
                Est. Expenses: ${summary.totalEstimatedExpenses.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-hairline bg-white p-5">
              <span className="font-mono text-[10px] uppercase tracking-widest text-slate">
                Settled Net Operating Profit
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold text-obsidian tabular-nums">
                ${summary.settledNet.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ash">
                Rev ${summary.settledRevenue.toLocaleString()} − Cost $
                {summary.settledExpenses.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-obsidian bg-obsidian p-5 text-white">
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                Partner A Share ({splitPct}%)
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                ${partnerASettled.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                Principal Infrastructure Lead
              </p>
            </div>
            <div className="rounded-xl border border-obsidian bg-charcoal p-5 text-white">
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                Partner B Share ({100 - splitPct}%)
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                ${partnerBSettled.toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                Studio Delivery &amp; Ops Lead
              </p>
            </div>
          </div>

          {/* Partner Split Simulator Bar */}
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-hairline bg-white p-5 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-obsidian">
                Partner Profit-Sharing Split Model ({splitPct} / {100 - splitPct})
              </h3>
              <p className="text-xs text-ash">
                Adjust split ratio to simulate distributions and auto-calculate
                new ledger entries.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={20}
                max={80}
                step={5}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                className="w-44 accent-black"
              />
              <button
                type="button"
                onClick={() => setSplitPct(50)}
                className="rounded border border-hairline px-2.5 py-1 font-mono text-xs text-obsidian hover:bg-alabaster"
              >
                Reset 50/50
              </button>
            </div>
          </div>

          {/* Business Ledger Table & Entry Form */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-hairline bg-white overflow-hidden lg:col-span-8">
              <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                Financial &amp; Expense Ledger
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-hairline bg-paper font-mono text-[10px] uppercase text-slate">
                    <tr>
                      <th className="px-4 py-3">Studio / Entry</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Partner A / B</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {ledger.map((row) => (
                      <tr key={row.id} className="hover:bg-paper">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-obsidian">
                            {row.studio_name}
                          </p>
                          <p className="text-[11px] text-ash">
                            {row.description}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[10px] text-ash">
                          {row.entry_type}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-obsidian">
                          {Number(row.amount_usd) < 0 ? "-" : "+"}$
                          {Math.abs(Number(row.amount_usd)).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[11px] text-ash tabular-nums">
                          ${Number(row.partner_a_share_usd).toLocaleString()} / $
                          {Number(row.partner_b_share_usd).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <form
              onSubmit={addLedgerEntry}
              className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-obsidian">
                <Plus className="h-4 w-4" /> Record Ledger Entry
              </h3>
              <input
                required
                placeholder="Studio Name"
                value={newEntry.studioName}
                onChange={(e) =>
                  setNewEntry({ ...newEntry, studioName: e.target.value })
                }
                className="w-full rounded-md border border-mist px-3 py-2 text-xs"
              />
              <select
                value={newEntry.entryType}
                onChange={(e) =>
                  setNewEntry({ ...newEntry, entryType: e.target.value })
                }
                className="w-full rounded-md border border-mist bg-white px-3 py-2 text-xs"
              >
                <option value="CONTRACT_REVENUE">Contract Revenue (+)</option>
                <option value="INFRA_EXPENSE">AWS / S3 Infra Expense (-)</option>
                <option value="DELIVERY_EXPENSE">Delivery / Build Expense (-)</option>
                <option value="PARTNER_DISTRIBUTION">Partner Distribution</option>
              </select>
              <input
                required
                placeholder="Description"
                value={newEntry.description}
                onChange={(e) =>
                  setNewEntry({ ...newEntry, description: e.target.value })
                }
                className="w-full rounded-md border border-mist px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="USD Amount"
                  value={newEntry.amountUsd}
                  onChange={(e) =>
                    setNewEntry({ ...newEntry, amountUsd: e.target.value })
                  }
                  className="rounded-md border border-mist px-3 py-2 text-xs"
                />
                <select
                  value={newEntry.status}
                  onChange={(e) =>
                    setNewEntry({ ...newEntry, status: e.target.value })
                  }
                  className="rounded-md border border-mist bg-white px-3 py-2 text-xs"
                >
                  <option value="SETTLED">SETTLED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="SCHEDULED">SCHEDULED</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-charcoal disabled:opacity-50"
              >
                Post to Ledger ({splitPct}/{100 - splitPct})
              </button>
            </form>
          </div>

          {/* Support Ticketing Desk */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-hairline bg-white overflow-hidden lg:col-span-8">
              <div className="border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash">
                Studio Support Ticketing Queue ({tickets.length})
              </div>
              <div className="divide-y divide-hairline">
                {tickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] text-slate">
                          {tkt.id} · {tkt.category}
                        </span>
                        <StatusPill status={tkt.priority} />
                        <StatusPill status={tkt.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-obsidian">
                        {tkt.subject}
                      </p>
                      <p className="mt-0.5 text-xs text-ash">
                        {tkt.studio_name} · Assignee: {tkt.assignee}
                      </p>
                    </div>
                    <select
                      value={tkt.status}
                      onChange={(e) =>
                        updateTicketStatus(
                          tkt.id,
                          e.target.value as SupportTicketRecord["status"]
                        )
                      }
                      className="rounded-md border border-obsidian bg-white px-2.5 py-1.5 font-mono text-xs"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={createTicket}
              className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4"
            >
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-obsidian">
                <Plus className="h-4 w-4" /> Open Support Ticket
              </h3>
              <input
                required
                placeholder="Studio Name"
                value={newTicket.studioName}
                onChange={(e) =>
                  setNewTicket({ ...newTicket, studioName: e.target.value })
                }
                className="w-full rounded-md border border-mist px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Ticket Subject"
                value={newTicket.subject}
                onChange={(e) =>
                  setNewTicket({ ...newTicket, subject: e.target.value })
                }
                className="w-full rounded-md border border-mist px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newTicket.category}
                  onChange={(e) =>
                    setNewTicket({ ...newTicket, category: e.target.value })
                  }
                  className="rounded-md border border-mist bg-white px-2.5 py-2 text-xs"
                >
                  <option value="DNS_CLOUDFRONT">DNS / CloudFront</option>
                  <option value="SIGNED_URL_AUTH">Signed URL Auth</option>
                  <option value="S3_MIGRATION">S3 Migration</option>
                  <option value="QUOTA_ADJUSTMENT">Quota Adjustment</option>
                  <option value="CUSTOM_BRANDING">Custom Branding</option>
                </select>
                <select
                  value={newTicket.priority}
                  onChange={(e) =>
                    setNewTicket({ ...newTicket, priority: e.target.value })
                  }
                  className="rounded-md border border-mist bg-white px-2.5 py-2 text-xs"
                >
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-obsidian py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-charcoal disabled:opacity-50"
              >
                Create Ticket
              </button>
            </form>
          </div>
        </div>
      )}
    </InternalShell>
  );
}

