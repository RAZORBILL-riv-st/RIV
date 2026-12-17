import { NextRequest, NextResponse } from "next/server";
import { requireInternalOps, safeErrorMessage, sanitizeTenantForClient } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { query } from "@/lib/db";
import { listLeads } from "@/lib/leads-repo";
import type {
  LedgerEntryRecord,
  ProjectRecord,
  SupportTicketRecord,
  TenantRecord,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const { error } = await requireInternalOps(req, "READ_OPS_OVERVIEW");
    if (error) return error;

    const [leads, projects, ledger, tickets, tenants] = await Promise.all([
      listLeads(),
      query<ProjectRecord>(
        "SELECT id, lead_id, tenant_id, studio_name, project_title, current_stage, scope_summary, contract_value_usd, estimated_expenses_usd, partner_split_pct, deposit_paid, brand_assets_received, infra_configured, client_signed_off, target_launch_date, milestones, created_at, updated_at FROM projects ORDER BY updated_at DESC"
      ),
      query<LedgerEntryRecord>(
        "SELECT id, project_id, studio_name, entry_type, description, amount_usd, partner_a_share_usd, partner_b_share_usd, status, recorded_at FROM ledger_entries ORDER BY recorded_at DESC"
      ),
      query<SupportTicketRecord>(
        "SELECT id, tenant_id, studio_name, subject, category, priority, status, assignee, created_at, updated_at FROM support_tickets ORDER BY created_at DESC"
      ),
      query<TenantRecord>(
        "SELECT * FROM tenants ORDER BY studio_name ASC"
      ),
    ]);

    const totalContractValue = projects.reduce(
      (sum, p) => sum + Number(p.contract_value_usd || 0),
      0
    );
    const totalEstimatedExpenses = projects.reduce(
      (sum, p) => sum + Number(p.estimated_expenses_usd || 0),
      0
    );
    const netProjectedMargin = totalContractValue - totalEstimatedExpenses;

    const settledRevenue = ledger
      .filter((e) => e.entry_type === "CONTRACT_REVENUE" && e.status === "SETTLED")
      .reduce((sum, e) => sum + Number(e.amount_usd || 0), 0);

    const settledExpenses = ledger
      .filter(
        (e) =>
          (e.entry_type === "INFRA_EXPENSE" || e.entry_type === "DELIVERY_EXPENSE") &&
          e.status === "SETTLED"
      )
      .reduce((sum, e) => sum + Math.abs(Number(e.amount_usd || 0)), 0);

    const settledNet = settledRevenue - settledExpenses;

    const pendingEntries = ledger.filter((e) => e.status !== "SETTLED");
    const pendingLedgerTotal = pendingEntries.reduce(
      (sum, e) => sum + Number(e.amount_usd || 0),
      0
    );
    const openTicketsList = tickets.filter((t) => t.status !== "RESOLVED");
    const priorityTickets = openTicketsList.filter(
      (t) => t.priority === "CRITICAL" || t.priority === "HIGH"
    ).length;

    return NextResponse.json({
      leads,
      projects,
      ledger,
      tickets,
      tenants: tenants.map(sanitizeTenantForClient),
      summary: {
        leadCount: leads.length,
        activeProjects: projects.filter((p) => p.current_stage !== "LAUNCHED").length,
        openTickets: openTicketsList.length,
        totalTickets: tickets.length,
        priorityTickets,
        totalContractValue,
        totalEstimatedExpenses,
        netProjectedMargin,
        settledRevenue,
        settledExpenses,
        settledNet,
        pendingLedgerTotal,
        pendingLedgerCount: pendingEntries.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "OPS_OVERVIEW_FAILED",
        message: safeErrorMessage(err, "Failed to load ops data.", "ops/overview"),
      },
      { status: 500 }
    );
  }
}
