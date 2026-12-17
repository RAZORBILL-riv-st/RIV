import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { insertLead, listLeads } from "@/lib/leads-repo";
import type { LeadStage } from "@/lib/types";
import { isValidEnum, parseJsonBody, validateLeadPayload } from "@/lib/validation";

const VALID_LEAD_STAGES: readonly LeadStage[] = [
  "NEW",
  "DISCOVERY_SCHEDULED",
  "SCOPING",
  "PROPOSAL_SENT",
  "CONVERTED",
  "ARCHIVED",
];

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseReady();
    const { error } = await requireInternalOps(req, "LIST_LEADS");
    if (error) return error;

    const leads = await listLeads();
    return NextResponse.json({ leads });
  } catch (err) {
    return NextResponse.json(
      { error: "LIST_LEADS_FAILED", message: safeErrorMessage(err, "Failed to load leads.", "ops/leads:GET") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { ctx, error } = await requireInternalOps(req, "CREATE_LEAD");
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const validation = validateLeadPayload(body, "DIRECT_REFERRAL");

    if (!validation.ok) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: validation.message },
        { status: 400 }
      );
    }

    let overrideStage: LeadStage = "NEW";
    if (body.stage !== undefined && body.stage !== "") {
      if (!isValidEnum(body.stage, VALID_LEAD_STAGES)) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message: "Invalid lead stage." },
          { status: 400 }
        );
      }
      overrideStage = body.stage;
    }

    const lead = await insertLead(validation.data, overrideStage);

    await recordAudit({
      tenantId: null,
      ctx,
      action: "CREATE_LEAD",
      resourceType: "LEAD",
      resourceId: lead.id,
      outcome: "ALLOWED",
      details: `Added studio lead '${validation.data.studioName}' to internal CRM.`,
    });

    return NextResponse.json({ lead }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "CREATE_LEAD_FAILED", message: safeErrorMessage(err, "Failed to create lead.", "ops/leads:POST") },
      { status: 500 }
    );
  }
}
