"use client";

import { MoreVertical, Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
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
    pendingLedgerTotal: 0,
    pendingLedgerCount: 0,
    openTickets: 0,
    totalTickets: 0,
    priorityTickets: 0,
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [openMenu, setOpenMenu] = useState<{
    id: string;
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const [editingEntry, setEditingEntry] = useState<{
    id: string;
    studioName: string;
    entryType: LedgerEntryRecord["entry_type"];
    description: string;
    amountUsd: string;
    status: LedgerEntryRecord["status"];
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [newEntry, setNewEntry] = useState({
    studioName: "",
    entryType: "CONTRACT_REVENUE" as LedgerEntryRecord["entry_type"],
    description: "",
    amountUsd: "",
    status: "SETTLED" as LedgerEntryRecord["status"],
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

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenu(null);
      }
    }
    function handleScrollOrResize() {
      setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, []);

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
      setBanner("Recorded ledger entry.");
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to add ledger entry");
    } finally {
      setSubmitting(false);
    }
  }

  function startEditEntry(row: LedgerEntryRecord) {
    setOpenMenu(null);
    setConfirmDeleteId(null);
    setEditingEntry({
      id: row.id,
      studioName: row.studio_name,
      entryType: row.entry_type,
      description: row.description,
      amountUsd: String(Math.abs(Number(row.amount_usd))),
      status: row.status,
    });
  }

  async function saveEditedEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editingEntry) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/ops/ledger/${editingEntry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studioName: editingEntry.studioName,
          entryType: editingEntry.entryType,
          description: editingEntry.description,
          amountUsd: Number(editingEntry.amountUsd),
          status: editingEntry.status,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.message || "Failed to update ledger entry");
        return;
      }
      setEditingEntry(null);
      setBanner("Updated ledger entry.");
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to update ledger entry");
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteLedgerEntry(id: string) {
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/ops/ledger/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner(data.message || "Failed to delete ledger entry");
        return;
      }
      setConfirmDeleteId(null);
      if (editingEntry?.id === id) setEditingEntry(null);
      setBanner(`Deleted ledger entry ${id}.`);
      await loadAll();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to delete ledger entry");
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

  return (
    <InternalShell
      systemBadge="RIV Operations — Track revenue, operating expenses & studio support"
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

          {/* Operations Financial & Support Summary */}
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
                Pending &amp; Scheduled Ledger
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {summary.pendingLedgerTotal < 0 ? "-" : ""}$
                {Math.abs(summary.pendingLedgerTotal).toLocaleString()}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                {summary.pendingLedgerCount} unsettled{" "}
                {summary.pendingLedgerCount === 1 ? "entry" : "entries"}
              </p>
            </div>
            <div className="rounded-xl border border-obsidian bg-charcoal p-5 text-white">
              <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                Open Support Tickets
              </span>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {summary.openTickets}
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                of {summary.totalTickets} total · {summary.priorityTickets} high/critical
              </p>
            </div>
          </div>

          {/* Business Ledger Table & Entry Form */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div
              ref={menuContainerRef}
              className="flex flex-col rounded-xl border border-hairline bg-white lg:col-span-8"
            >
              <div className="flex items-center justify-between border-b border-hairline bg-alabaster px-5 py-3 font-mono text-[11px] uppercase tracking-wider text-ash rounded-t-xl">
                <span>Financial &amp; Expense Ledger ({ledger.length})</span>
              </div>

              {editingEntry && (
                <form
                  onSubmit={saveEditedEntry}
                  className="border-b border-obsidian bg-paper p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-obsidian">
                      Edit Ledger Entry · {editingEntry.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingEntry(null)}
                      className="font-mono text-[11px] text-ash hover:text-obsidian"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      placeholder="Studio Name"
                      value={editingEntry.studioName}
                      onChange={(e) =>
                        setEditingEntry({
                          ...editingEntry,
                          studioName: e.target.value,
                        })
                      }
                      className="rounded-md border border-mist bg-white px-3 py-2 text-xs"
                    />
                    <select
                      value={editingEntry.entryType}
                      onChange={(e) =>
                        setEditingEntry({
                          ...editingEntry,
                          entryType: e.target.value as LedgerEntryRecord["entry_type"],
                        })
                      }
                      className="rounded-md border border-mist bg-white px-3 py-2 text-xs"
                    >
                      <option value="CONTRACT_REVENUE">Contract Revenue (+)</option>
                      <option value="DELIVERY_EXPENSE">Delivery / Build Expense (-)</option>
                      {editingEntry.entryType === "INFRA_EXPENSE" && (
                        <option value="INFRA_EXPENSE">Infra Expense (-)</option>
                      )}
                      {editingEntry.entryType === "PARTNER_DISTRIBUTION" && (
                        <option value="PARTNER_DISTRIBUTION">Distribution</option>
                      )}
                    </select>
                    <input
                      required
                      placeholder="Description"
                      value={editingEntry.description}
                      onChange={(e) =>
                        setEditingEntry({
                          ...editingEntry,
                          description: e.target.value,
                        })
                      }
                      className="rounded-md border border-mist bg-white px-3 py-2 text-xs sm:col-span-2"
                    />
                    <input
                      required
                      type="number"
                      step="0.01"
                      placeholder="USD Amount"
                      value={editingEntry.amountUsd}
                      onChange={(e) =>
                        setEditingEntry({
                          ...editingEntry,
                          amountUsd: e.target.value,
                        })
                      }
                      className="rounded-md border border-mist bg-white px-3 py-2 text-xs"
                    />
                    <select
                      value={editingEntry.status}
                      onChange={(e) =>
                        setEditingEntry({
                          ...editingEntry,
                          status: e.target.value as LedgerEntryRecord["status"],
                        })
                      }
                      className="rounded-md border border-mist bg-white px-3 py-2 text-xs"
                    >
                      <option value="SETTLED">SETTLED</option>
                      <option value="PENDING">PENDING</option>
                      <option value="SCHEDULED">SCHEDULED</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-md bg-obsidian px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-charcoal disabled:opacity-50"
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingEntry(null)}
                      className="rounded-md border border-hairline bg-white px-4 py-2 text-xs text-ash hover:text-obsidian"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="flex-1 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-hairline bg-paper font-mono text-[10px] uppercase text-slate">
                    <tr>
                      <th className="px-4 py-3">Studio / Entry</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {ledger.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-ash"
                        >
                          No ledger entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      ledger.map((row) => (
                        <React.Fragment key={row.id}>
                          <tr className="hover:bg-paper">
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
                            <td className="px-4 py-3">
                              <StatusPill status={row.status} />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                aria-label={`Actions for ${row.studio_name} ledger entry`}
                                aria-haspopup="menu"
                                aria-expanded={openMenu?.id === row.id}
                                onClick={(e) => {
                                  if (openMenu?.id === row.id) {
                                    setOpenMenu(null);
                                    return;
                                  }
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const menuWidth = 144;
                                  const menuHeight = 84;
                                  const openUp =
                                    window.innerHeight - rect.bottom < menuHeight + 12;
                                  setOpenMenu({
                                    id: row.id,
                                    top: openUp ? rect.top - 4 : rect.bottom + 4,
                                    left: Math.max(8, rect.right - menuWidth),
                                    openUp,
                                  });
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-white text-obsidian hover:border-obsidian hover:bg-alabaster"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                          {confirmDeleteId === row.id && (
                            <tr className="bg-alabaster">
                              <td colSpan={5} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono text-[11px] text-obsidian">
                                    Delete entry <strong>{row.id}</strong> ({row.studio_name})?
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => deleteLedgerEntry(row.id)}
                                      className="rounded bg-obsidian px-3 py-1 font-mono text-[11px] font-semibold text-white hover:bg-charcoal disabled:opacity-50"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="rounded border border-hairline bg-white px-3 py-1 font-mono text-[11px] text-ash hover:text-obsidian"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {openMenu && (() => {
                const activeRow = ledger.find((r) => r.id === openMenu.id);
                if (!activeRow) return null;
                return (
                  <div
                    role="menu"
                    style={{
                      top: openMenu.top,
                      left: openMenu.left,
                      transform: openMenu.openUp ? "translateY(-100%)" : undefined,
                    }}
                    className="fixed z-50 w-36 overflow-hidden rounded-lg border border-obsidian bg-white py-1 shadow-monolith"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => startEditEntry(activeRow)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-obsidian hover:bg-alabaster"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenu(null);
                        setConfirmDeleteId(activeRow.id);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-obsidian hover:bg-alabaster"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                );
              })()}
            </div>

            <form
              onSubmit={addLedgerEntry}
              className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4 self-start"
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
                  setNewEntry({
                    ...newEntry,
                    entryType: e.target.value as LedgerEntryRecord["entry_type"],
                  })
                }
                className="w-full rounded-md border border-mist bg-white px-3 py-2 text-xs"
              >
                <option value="CONTRACT_REVENUE">Contract Revenue (+)</option>
                <option value="DELIVERY_EXPENSE">Delivery / Build Expense (-)</option>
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
                    setNewEntry({
                      ...newEntry,
                      status: e.target.value as LedgerEntryRecord["status"],
                    })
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
                Post to Ledger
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
              className="rounded-xl border border-hairline bg-white p-5 space-y-3 lg:col-span-4 self-start"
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
