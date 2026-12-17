import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, queryOne, withTransaction } from "@/lib/db";
import type { LeadRecord, LeadStage } from "@/lib/types";
import { isValidEnum, parseFiniteNumber, parseJsonBody } from "@/lib/validation";

const VALID_LEAD_STAGES: readonly LeadStage[] = [
  "NEW",
  "DISCOVERY_SCHEDULED",
  "SCOPING",
  "PROPOSAL_SENT",
  "CONVERTED",
  "ARCHIVED",
];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireInternalOps(req, "UPDATE_LEAD");
    if (error) return error;

    const existing = await queryOne<LeadRecord>(
      "SELECT * FROM leads WHERE id = $1",
      [id]
    );
    if (!existing) {
      return NextResponse.json(
        { error: "LEAD_NOT_FOUND", message: "Lead not found." },
        { status: 404 }
      );
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === "CONVERT_TO_PROJECT") {
      if (existing.stage === "CONVERTED") {
        return NextResponse.json(
          {
            error: "LEAD_ALREADY_CONVERTED",
            message: "This lead has already been converted to a project.",
          },
          { status: 409 }
        );
      }

      const existingProject = await queryOne<{ id: string }>(
        "SELECT id FROM projects WHERE lead_id = $1",
        [existing.id]
      );
      if (existingProject) {
        return NextResponse.json(
          {
            error: "LEAD_ALREADY_CONVERTED",
            message: `Lead is already linked to project ${existingProject.id}.`,
          },
          { status: 409 }
        );
      }

      const contractValue =
        body.contractValueUsd !== undefined
          ? parseFiniteNumber(body.contractValueUsd, { min: 0, max: 100_000_000 })
          : 0;
      const estimatedExpenses =
        body.estimatedExpensesUsd !== undefined
          ? parseFiniteNumber(body.estimatedExpensesUsd, { min: 0, max: 100_000_000 })
          : 0;

      if (contractValue === null || estimatedExpenses === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Contract value and estimated expenses must be valid non-negative numbers." },
          { status: 400 }
        );
      }

      const targetLaunchDate =
        typeof body.targetLaunchDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.targetLaunchDate)
          ? body.targetLaunchDate
          : new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

      const projectId = newId("prj");
      const projectTitle =
        String(body.projectTitle ?? "").trim().slice(0, 160) ||
        `${existing.studio_name} — ${existing.estimated_storage_tb}TB Custom Gallery Core`;
      const scopeSummary =
        String(body.scopeSummary ?? "").trim().slice(0, 2000) ||
        `Custom BYO storage integration (${existing.estimated_storage_tb}TB target, ${existing.expected_monthly_traffic}) for ${existing.current_website_url || existing.studio_name}.`;

      const opsOwner = ctx.actorName || "Razorbill Ops";
      const milestones = [
        { key: "PROPOSAL_GENERATION", label: "Proposal Generation", completed: true, owner: opsOwner },
        { key: "CUSTOM_SCOPING", label: "Custom Scoping", completed: false, owner: opsOwner },
        { key: "INITIAL_PAYMENT", label: "Initial Payment", completed: false, owner: opsOwner },
        { key: "BRAND_ASSET_COLLECTION", label: "Brand Asset Collection", completed: false, owner: opsOwner },
        { key: "INFRA_CONFIGURATION", label: "Storage & Domain Setup", completed: false, owner: opsOwner },
        { key: "CLIENT_SIGN_OFF", label: "Client Sign-off", completed: false, owner: existing.contact_name },
        { key: "LAUNCHED", label: "Launch Milestone", completed: false, owner: opsOwner },
      ];

      const { project, updatedLead } = await withTransaction(async (client) => {
        const lockLead = await client.query<{ stage: string }>(
          "SELECT stage FROM leads WHERE id = $1 FOR UPDATE",
          [existing.id]
        );
        if (lockLead.rows[0]?.stage === "CONVERTED") {
          throw new Error("LEAD_ALREADY_CONVERTED");
        }

        const prjRes = await client.query(
          `INSERT INTO projects (
            id, lead_id, tenant_id, studio_name, project_title, current_stage,
            scope_summary, contract_value_usd, estimated_expenses_usd, partner_split_pct,
            deposit_paid, brand_assets_received, infra_configured, client_signed_off,
            target_launch_date, milestones
          ) VALUES ($1,$2,NULL,$3,$4,'CUSTOM_SCOPING',$5,$6,$7,50.00,false,false,false,false,$8,$9::jsonb)
          RETURNING *`,
          [
            projectId,
            existing.id,
            existing.studio_name,
            projectTitle,
            scopeSummary,
            contractValue,
            estimatedExpenses,
            targetLaunchDate,
            JSON.stringify(milestones),
          ]
        );

        const leadRes = await client.query(
          `UPDATE leads SET stage = 'CONVERTED', updated_at = NOW() WHERE id = $1 RETURNING *`,
          [existing.id]
        );

        return { project: prjRes.rows[0], updatedLead: leadRes.rows[0] };
      });

      await recordAudit({
        tenantId: null,
        ctx,
        action: "CONVERT_LEAD_TO_PROJECT",
        resourceType: "PROJECT",
        resourceId: projectId,
        outcome: "ALLOWED",
        details: `Converted lead '${existing.studio_name}' into project '${projectTitle}'.`,
      });

      return NextResponse.json({ lead: updatedLead, project });
    }

    if (body.stage !== undefined && !isValidEnum(body.stage, VALID_LEAD_STAGES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid lead stage." },
        { status: 400 }
      );
    }

    let estimatedStorageTb: number | null = null;
    if (body.estimatedStorageTb !== undefined && body.estimatedStorageTb !== null) {
      estimatedStorageTb = parseFiniteNumber(body.estimatedStorageTb, {
        min: 0.5,
        max: 5000,
      });
      if (estimatedStorageTb === null) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Estimated storage TB must be between 0.5 and 5000." },
          { status: 400 }
        );
      }
      estimatedStorageTb = Number(estimatedStorageTb.toFixed(2));
    }

    const updated = await queryOne<LeadRecord>(
      `UPDATE leads SET
        stage = COALESCE($2, stage),
        discovery_notes = COALESCE($3, discovery_notes),
        expected_monthly_traffic = COALESCE($4, expected_monthly_traffic),
        estimated_storage_tb = COALESCE($5, estimated_storage_tb),
        preferred_slot = COALESCE($6, preferred_slot),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [
        id,
        body.stage ?? null,
        body.discoveryNotes !== undefined
          ? String(body.discoveryNotes).trim().slice(0, 2000)
          : null,
        body.expectedMonthlyTraffic !== undefined
          ? String(body.expectedMonthlyTraffic).trim().slice(0, 120)
          : null,
        estimatedStorageTb,
        body.preferredSlot !== undefined
          ? String(body.preferredSlot).trim().slice(0, 80)
          : null,
      ]
    );

    await recordAudit({
      tenantId: null,
      ctx,
      action: "UPDATE_LEAD_NOTES",
      resourceType: "LEAD",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated lead stage/discovery notes for ${existing.studio_name}.`,
    });

    return NextResponse.json({ lead: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "LEAD_ALREADY_CONVERTED") {
      return NextResponse.json(
        { error: "LEAD_ALREADY_CONVERTED", message: "Lead already converted." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "UPDATE_LEAD_FAILED", message: safeErrorMessage(err, "Failed to update lead.", "ops/leads/[id]") },
      { status: 500 }
    );
  }
}
