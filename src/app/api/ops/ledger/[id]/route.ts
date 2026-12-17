import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { query, queryOne } from "@/lib/db";
import type { LedgerEntryRecord } from "@/lib/types";
import { parseJsonBody, validateLedgerInput } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireInternalOps(req, "UPDATE_LEDGER_ENTRY");
    if (error) return error;

    const existing = await queryOne<LedgerEntryRecord>(
      "SELECT * FROM ledger_entries WHERE id = $1",
      [id]
    );
    if (!existing) {
      return NextResponse.json(
        { error: "LEDGER_ENTRY_NOT_FOUND", message: "Ledger entry not found." },
        { status: 404 }
      );
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const validation = validateLedgerInput({
      studioName: body.studioName ?? existing.studio_name,
      description: body.description ?? existing.description,
      entryType: body.entryType ?? existing.entry_type,
      status: body.status ?? existing.status,
      amountUsd: body.amountUsd ?? existing.amount_usd,
    });
    if (!validation.ok) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: validation.message },
        { status: 400 }
      );
    }

    const { studioName, description, entryType, status, signedAmount } = validation.data;

    const [entry] = await query<LedgerEntryRecord>(
      `UPDATE ledger_entries SET
        studio_name = $2,
        entry_type = $3,
        description = $4,
        amount_usd = $5,
        partner_a_share_usd = 0,
        partner_b_share_usd = 0,
        status = $6
      WHERE id = $1
      RETURNING *`,
      [id, studioName, entryType, description, signedAmount, status]
    );

    await recordAudit({
      tenantId: null,
      ctx,
      action: "UPDATE_LEDGER_ENTRY",
      resourceType: "LEDGER",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated ledger entry ${id} (${entryType}, ${signedAmount} USD, ${status}) for ${studioName}.`,
    });

    return NextResponse.json({ entry });
  } catch (err) {
    return NextResponse.json(
      { error: "LEDGER_UPDATE_FAILED", message: safeErrorMessage(err, "Failed to update ledger entry.", "ops/ledger/[id]:PATCH") },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { id } = await context.params;
    const { ctx, error } = await requireInternalOps(req, "DELETE_LEDGER_ENTRY");
    if (error) return error;

    const [deleted] = await query<LedgerEntryRecord>(
      "DELETE FROM ledger_entries WHERE id = $1 RETURNING *",
      [id]
    );
    if (!deleted) {
      return NextResponse.json(
        { error: "LEDGER_ENTRY_NOT_FOUND", message: "Ledger entry not found." },
        { status: 404 }
      );
    }

    await recordAudit({
      tenantId: null,
      ctx,
      action: "DELETE_LEDGER_ENTRY",
      resourceType: "LEDGER",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Deleted ledger entry ${id} (${deleted.entry_type}, ${deleted.amount_usd} USD) for ${deleted.studio_name}.`,
    });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: "LEDGER_DELETE_FAILED", message: safeErrorMessage(err, "Failed to delete ledger entry.", "ops/ledger/[id]:DELETE") },
      { status: 500 }
    );
  }
}
