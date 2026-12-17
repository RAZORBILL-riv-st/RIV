import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne } from "@/lib/db";
import type { LedgerEntryRecord } from "@/lib/types";
import { isValidEnum, parseFiniteNumber, parseJsonBody } from "@/lib/validation";

const VALID_ENTRY_TYPES: readonly LedgerEntryRecord["entry_type"][] = [
  "CONTRACT_REVENUE",
  "INFRA_EXPENSE",
  "DELIVERY_EXPENSE",
  "PARTNER_DISTRIBUTION",
];

const VALID_STATUSES: readonly LedgerEntryRecord["status"][] = [
  "SETTLED",
  "PENDING",
  "SCHEDULED",
];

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

    const studioName = String(body.studioName ?? "").trim().slice(0, 140);
    const description = String(body.description ?? "").trim().slice(0, 500);
    const entryType = body.entryType ?? "CONTRACT_REVENUE";
    const status = body.status ?? "SETTLED";
    const rawAmount = parseFiniteNumber(body.amountUsd, { min: -100_000_000, max: 100_000_000 });
    const splitPct =
      body.partnerSplitPct !== undefined
        ? parseFiniteNumber(body.partnerSplitPct, { min: 0, max: 100 })
        : 50;

    if (!studioName || !description || rawAmount === null || rawAmount === 0) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Studio, description, and a valid non-zero amount are required." },
        { status: 400 }
      );
    }
    if (!isValidEnum(entryType, VALID_ENTRY_TYPES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ledger entry type." },
        { status: 400 }
      );
    }
    if (!isValidEnum(status, VALID_STATUSES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ledger entry status." },
        { status: 400 }
      );
    }
    if (splitPct === null) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Partner split percentage must be between 0 and 100." },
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

    const signedAmount =
      (entryType === "INFRA_EXPENSE" || entryType === "DELIVERY_EXPENSE") && rawAmount > 0
        ? -rawAmount
        : rawAmount;

    const partnerAShare = Number(((signedAmount * splitPct) / 100).toFixed(2));
    const partnerBShare = Number((signedAmount - partnerAShare).toFixed(2));
    const id = newId("led");

    const [entry] = await query(
      `INSERT INTO ledger_entries (
        id, project_id, studio_name, entry_type, description,
        amount_usd, partner_a_share_usd, partner_b_share_usd, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *`,
      [
        id,
        projectId,
        studioName,
        entryType,
        description,
        signedAmount,
        partnerAShare,
        partnerBShare,
        status,
      ]
    );

    await recordAudit({
      tenantId: null,
      ctx,
      action: "CREATE_LEDGER_ENTRY",
      resourceType: "LEDGER",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Recorded ${entryType} (${signedAmount} USD) for ${studioName} with ${splitPct}/${100 - splitPct} split.`,
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "LEDGER_WRITE_FAILED", message: safeErrorMessage(err, "Failed to record ledger entry.", "ops/ledger") },
      { status: 500 }
    );
  }
}

