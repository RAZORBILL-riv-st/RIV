import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, requireInternalOps, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { newId, query, queryOne } from "@/lib/db";
import type { SupportTicketRecord } from "@/lib/types";
import { isValidEnum, parseJsonBody } from "@/lib/validation";

const VALID_CATEGORIES: readonly SupportTicketRecord["category"][] = [
  "SIGNED_URL_AUTH",
  "S3_MIGRATION",
  "DNS_CLOUDFRONT",
  "QUOTA_ADJUSTMENT",
  "CUSTOM_BRANDING",
];
const VALID_PRIORITIES: readonly SupportTicketRecord["priority"][] = [
  "CRITICAL",
  "HIGH",
  "NORMAL",
];
const VALID_STATUSES: readonly SupportTicketRecord["status"][] = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
];

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { ctx, error } = await requireInternalOps(req, "CREATE_SUPPORT_TICKET");
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const studioName = String(body.studioName ?? "").trim().slice(0, 140);
    const subject = String(body.subject ?? "").trim().slice(0, 240);
    if (!studioName || !subject) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Studio name and ticket subject required." },
        { status: 400 }
      );
    }

    const category = body.category ?? "DNS_CLOUDFRONT";
    const priority = body.priority ?? "NORMAL";
    if (!isValidEnum(category, VALID_CATEGORIES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ticket category." },
        { status: 400 }
      );
    }
    if (!isValidEnum(priority, VALID_PRIORITIES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ticket priority." },
        { status: 400 }
      );
    }

    const tenantId = body.tenantId ? String(body.tenantId).trim() : null;
    if (tenantId) {
      const tenantExists = await queryOne<{ id: string }>(
        "SELECT id FROM tenants WHERE id = $1",
        [tenantId]
      );
      if (!tenantExists) {
        return NextResponse.json(
          { error: "TENANT_NOT_FOUND", message: "Referenced tenant does not exist." },
          { status: 404 }
        );
      }
    }

    const id = newId("tkt");
    const [ticket] = await query<SupportTicketRecord>(
      `INSERT INTO support_tickets (id, tenant_id, studio_name, subject, category, priority, status, assignee)
       VALUES ($1,$2,$3,$4,$5,$6,'OPEN',$7)
       RETURNING *`,
      [
        id,
        tenantId,
        studioName,
        subject,
        category,
        priority,
        String(body.assignee ?? (ctx.actorName || "Razorbill Ops")).trim().slice(0, 120),
      ]
    );

    await recordAudit({
      tenantId,
      ctx,
      action: "CREATE_SUPPORT_TICKET",
      resourceType: "SUPPORT_TICKET",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Opened support ticket '${subject}' for ${studioName}.`,
    });

    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "CREATE_TICKET_FAILED", message: safeErrorMessage(err, "Failed to create support ticket.", "ops/tickets:POST") },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    await ensureDatabaseReady();
    const { ctx, error } = await requireInternalOps(req, "UPDATE_SUPPORT_TICKET");
    if (error) return error;

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Ticket ID required." },
        { status: 400 }
      );
    }

    if (body.status !== undefined && !isValidEnum(body.status, VALID_STATUSES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ticket status." },
        { status: 400 }
      );
    }
    if (body.priority !== undefined && !isValidEnum(body.priority, VALID_PRIORITIES)) {
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Invalid ticket priority." },
        { status: 400 }
      );
    }

    const [ticket] = await query<SupportTicketRecord>(
      `UPDATE support_tickets SET
        status = COALESCE($2, status),
        priority = COALESCE($3, priority),
        assignee = COALESCE($4, assignee),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [
        id,
        body.status ?? null,
        body.priority ?? null,
        body.assignee !== undefined
          ? String(body.assignee).trim().slice(0, 120)
          : null,
      ]
    );

    if (!ticket) {
      return NextResponse.json({ error: "TICKET_NOT_FOUND", message: "Ticket not found." }, { status: 404 });
    }

    await recordAudit({
      tenantId: ticket.tenant_id,
      ctx,
      action: "UPDATE_SUPPORT_TICKET",
      resourceType: "SUPPORT_TICKET",
      resourceId: id,
      outcome: "ALLOWED",
      details: `Updated ticket ${id} status to ${ticket.status}.`,
    });

    return NextResponse.json({ ticket });
  } catch (err) {
    return NextResponse.json(
      { error: "UPDATE_TICKET_FAILED", message: safeErrorMessage(err, "Failed to update support ticket.", "ops/tickets:PATCH") },
      { status: 500 }
    );
  }
}

