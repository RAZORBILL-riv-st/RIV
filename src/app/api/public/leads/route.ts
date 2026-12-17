import { NextRequest, NextResponse } from "next/server";
import { checkSameOrigin, recordAudit, safeErrorMessage } from "@/lib/auth";
import { ensureDatabaseReady } from "@/lib/bootstrap";
import { insertLead } from "@/lib/leads-repo";
import {
  checkRateLimit,
  getClientIp,
  parseJsonBody,
  validateLeadPayload,
} from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const originErr = checkSameOrigin(req);
    if (originErr) return originErr;

    const clientIp = getClientIp(req);
    const limit = checkRateLimit(`public-lead:${clientIp}`, 25, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMIT_EXCEEDED",
          message: "Too many submissions. Please wait a moment and try again.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSec) },
        }
      );
    }

    const parsed = await parseJsonBody(req);
    if (!parsed.ok) return parsed.response;

    await ensureDatabaseReady();
    const validation = validateLeadPayload(parsed.data, "BOOK_CONSULTATION");

    if (!validation.ok) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message: validation.message,
        },
        { status: 400 }
      );
    }

    const lead = await insertLead(validation.data);
    await recordAudit({
      tenantId: null,
      ctx: {
        actorId: validation.data.contactEmail,
        role: "PUBLIC_VISITOR",
      },
      action:
        validation.data.sourceChannel === "BOOK_CONSULTATION"
          ? "PUBLIC_CONSULTATION_BOOKED"
          : "PUBLIC_CONTACT_ENQUIRY",
      resourceType: "LEAD",
      resourceId: lead.id,
      outcome: "ALLOWED",
      details: `Captured ${validation.data.sourceChannel} submission from ${validation.data.studioName} (${validation.data.estimatedStorageTb} TB estimated).`,
    });

    return NextResponse.json(
      {
        lead,
        message:
          validation.data.sourceChannel === "BOOK_CONSULTATION"
            ? "Consultation request logged in Razorbill CRM."
            : "Enquiry received by Razorbill Studio Operations.",
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "PUBLIC_INTAKE_FAILED",
        message: safeErrorMessage(err, "Failed to save enquiry.", "public/leads"),
      },
      { status: 500 }
    );
  }
}
