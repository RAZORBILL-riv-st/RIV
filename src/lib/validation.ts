import { NextRequest, NextResponse } from "next/server";
import type { LedgerEntryRecord } from "./types";

export const VALID_LEDGER_ENTRY_TYPES: readonly LedgerEntryRecord["entry_type"][] = [
  "CONTRACT_REVENUE",
  "INFRA_EXPENSE",
  "DELIVERY_EXPENSE",
  "PARTNER_DISTRIBUTION",
];

export const VALID_LEDGER_STATUSES: readonly LedgerEntryRecord["status"][] = [
  "SETTLED",
  "PENDING",
  "SCHEDULED",
];

export interface ValidatedLedgerInput {
  studioName: string;
  description: string;
  entryType: LedgerEntryRecord["entry_type"];
  status: LedgerEntryRecord["status"];
  signedAmount: number;
}

export function validateLedgerInput(
  body: Record<string, unknown>
): { ok: true; data: ValidatedLedgerInput } | { ok: false; message: string } {
  const studioName = String(body.studioName ?? "").trim().slice(0, 140);
  const description = String(body.description ?? "").trim().slice(0, 500);
  const entryType = body.entryType ?? "CONTRACT_REVENUE";
  const status = body.status ?? "SETTLED";
  const rawAmount = parseFiniteNumber(body.amountUsd, {
    min: -100_000_000,
    max: 100_000_000,
  });

  if (!studioName || !description || rawAmount === null || rawAmount === 0) {
    return {
      ok: false,
      message: "Studio, description, and a valid non-zero amount are required.",
    };
  }
  if (!isValidEnum(entryType, VALID_LEDGER_ENTRY_TYPES)) {
    return { ok: false, message: "Invalid ledger entry type." };
  }
  if (!isValidEnum(status, VALID_LEDGER_STATUSES)) {
    return { ok: false, message: "Invalid ledger entry status." };
  }

  const signedAmount =
    (entryType === "INFRA_EXPENSE" || entryType === "DELIVERY_EXPENSE") &&
    rawAmount > 0
      ? -rawAmount
      : rawAmount;

  return {
    ok: true,
    data: {
      studioName,
      description,
      entryType,
      status,
      signedAmount: Number(signedAmount.toFixed(2)),
    },
  };
}

export interface LeadInput {
  studioName: string;
  contactName: string;
  contactEmail: string;
  currentWebsiteUrl: string;
  studioSize: string;
  expectedMonthlyTraffic: string;
  estimatedStorageTb: number;
  sourceChannel: "BOOK_CONSULTATION" | "CONTACT_FORM" | "DIRECT_REFERRAL";
  preferredSlot: string;
  discoveryNotes: string;
  stage: "NEW" | "DISCOVERY_SCHEDULED";
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BUCKET_NAME_REGEX = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const IAM_ROLE_ARN_REGEX =
  /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]{1,64}$/;
const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/;
const MIME_TYPE_REGEX = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/i;

const BLOCKED_UPLOAD_MIME_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "application/javascript",
  "text/javascript",
  "application/x-javascript",
  "text/ecmascript",
  "application/ecmascript",
]);

/**
 * Safely parses a JSON request body as a plain object, returning a 400 NextResponse on failure.
 */
export async function parseJsonBody(
  req: NextRequest
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "INVALID_JSON_BODY", message: "Request body must be a JSON object." },
          { status: 400 }
        ),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "INVALID_JSON_BODY", message: "Malformed JSON request body." },
        { status: 400 }
      ),
    };
  }
}

export function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local-client"
  );
}

export function isValidEnum<T extends string>(
  value: unknown,
  allowed: readonly T[]
): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function parseFiniteNumber(
  value: unknown,
  options: { min?: number; max?: number; integer?: boolean } = {}
): number | null {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (options.integer && !Number.isInteger(num)) return null;
  if (options.min !== undefined && num < options.min) return null;
  if (options.max !== undefined && num > options.max) return null;
  return num;
}

/**
 * Normalizes and validates website URLs so only http/https schemes can be stored or rendered.
 * Returns an empty string when empty, or null if the scheme/format is unsafe or invalid.
 */
export function sanitizeHttpUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return "";
  if (value.length > 2048) return null;

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
    ? value
    : `https://${value}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return true;
  }

  // IPv6 ULA / link-local / mapped IPv4
  if (
    host.startsWith("fe80:") ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("::ffff:")
  ) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((o) => o > 255)) return true;
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates external S3-compatible endpoint URLs (e.g. Cloudflare R2) and blocks SSRF targets.
 */
export function validateR2EndpointUrl(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!value || value.length > 512) return null;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function validateBucketName(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!BUCKET_NAME_REGEX.test(value) || value.includes("..")) {
    return null;
  }
  return value;
}

export function validateIamRoleArn(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  if (!IAM_ROLE_ARN_REGEX.test(value)) {
    return null;
  }
  return value;
}

export function validateDomainHostname(raw: unknown): string | null {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) return "";
  const stripped = value.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!HOSTNAME_REGEX.test(stripped)) {
    return null;
  }
  return stripped;
}

export function hasPathTraversal(keyOrPrefix: string): boolean {
  if (/[\x00-\x1f\x7f\\]/.test(keyOrPrefix)) return true;
  return keyOrPrefix.split("/").some((seg) => seg === ".." || seg === ".");
}

export function validateUploadContentType(raw: unknown): string | null {
  const value = String(raw ?? "application/octet-stream")
    .trim()
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!value || !MIME_TYPE_REGEX.test(value)) {
    return null;
  }
  if (BLOCKED_UPLOAD_MIME_TYPES.has(value)) {
    return null;
  }
  return value;
}

export function isValidEmail(raw: unknown): boolean {
  const email = String(raw ?? "").trim();
  return email.length <= 254 && EMAIL_REGEX.test(email);
}

export function validateLeadPayload(
  body: Record<string, unknown>,
  defaultChannel: "BOOK_CONSULTATION" | "CONTACT_FORM" | "DIRECT_REFERRAL"
): { ok: true; data: LeadInput } | { ok: false; message: string } {
  const studioName = String(body.studioName ?? "").trim().slice(0, 140);
  const contactName = String(body.contactName ?? "").trim().slice(0, 120);
  const contactEmail = String(body.contactEmail ?? "").trim().toLowerCase().slice(0, 254);

  if (!studioName || !contactName || !contactEmail) {
    return {
      ok: false,
      message: "Studio name, contact name, and email address are required.",
    };
  }

  if (!isValidEmail(contactEmail)) {
    return {
      ok: false,
      message: "Please enter a valid work email address.",
    };
  }

  const safeUrl = sanitizeHttpUrl(body.currentWebsiteUrl);
  if (safeUrl === null) {
    return {
      ok: false,
      message: "Website URL must be a valid http:// or https:// address.",
    };
  }

  const rawStorage = Number(body.estimatedStorageTb ?? 4);
  const estimatedStorageTb =
    Number.isFinite(rawStorage) && rawStorage >= 0.5 && rawStorage <= 5000
      ? Number(rawStorage.toFixed(2))
      : 4;

  const sourceChannel =
    body.sourceChannel === "CONTACT_FORM"
      ? "CONTACT_FORM"
      : body.sourceChannel === "DIRECT_REFERRAL"
        ? "DIRECT_REFERRAL"
        : defaultChannel;

  const stage =
    sourceChannel === "BOOK_CONSULTATION" ? "DISCOVERY_SCHEDULED" : "NEW";

  return {
    ok: true,
    data: {
      studioName,
      contactName,
      contactEmail,
      currentWebsiteUrl: safeUrl,
      studioSize: String(body.studioSize ?? "6-15 Photographers").trim().slice(0, 80),
      expectedMonthlyTraffic: String(
        body.expectedMonthlyTraffic ?? "50,000 - 150,000 gallery views/mo"
      )
        .trim()
        .slice(0, 120),
      estimatedStorageTb,
      sourceChannel,
      preferredSlot: String(body.preferredSlot ?? "Flexible").trim().slice(0, 80),
      discoveryNotes: String(body.discoveryNotes ?? "").trim().slice(0, 2000),
      stage,
    },
  };
}

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  maxRequests = 20,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  // Prevent unbounded memory growth from arbitrary keys
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, entry] of rateBuckets.entries()) {
      if (entry.timestamps.every((ts) => ts <= cutoff)) {
        rateBuckets.delete(bucketKey);
      }
    }
  }

  const bucket = rateBuckets.get(key) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateBuckets.set(key, { timestamps: recent });
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTests() {
  rateBuckets.clear();
}
