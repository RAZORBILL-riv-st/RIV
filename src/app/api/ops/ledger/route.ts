import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne } from "@/lib/db";
import { parseJsonBody, validateLedgerInput } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { ctx, error } = await requireInternalOps(req, "CREATE_LEDGER_ENTRY");
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const validation = validateLedgerInput(body);
    if (!validation.ok) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: validation.message },
        { status: 400 }
      );
    }

    const projectId = body.projectId ? String(body.projectId).trim() : null;
    if (projectId) {
      const prj = await queryOne<{ id: string }>(
        "SELECT id FROM projects WHERE id = $1",
        [projectId]
      );
      if (!prj) {
        return NextResponse.json(
          { error: "PROJECT_NOT_FOUND", message: "Referenced project does not exist." },
          { status: 404 }
        );
      }
    }

    const { studioName, description, entryType, status, signedAmount } = validation.data;
    const id = newId("led");

    const [entry] = await query(
      `INSERT INTO ledger_entries (
        id, project_id, studio_name, entry_type, description,
        amount_usd, partner_a_share_usd, partner_b_share_usd, status
      ) VALUES ($1,$2,$3,$4,$5,$6,0,0,$7)
      RETURNING *`,
      [id, projectId, studioName, entryType, description, signedAmount, status]
    );

    await recordAudit({
      tenantId: null,
      ctx,
      action: "CREATE_LEDGER_ENTRY",
      resourceType: "LEDGER",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Recorded ${entryType} (${signedAmount} USD, ${status}) for ${studioName}.`,
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "LEDGER_WRITE_FAILED", message: safeErrorMessage(err, "Failed to record ledger entry.", "ops/ledger") },
      { status: 500 }
    );
  }
}
