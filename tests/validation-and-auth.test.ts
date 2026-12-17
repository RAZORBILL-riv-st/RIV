import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { checkSameOrigin, getSessionAuthContext } from "../src/lib/auth";
import { decryptSecret, encryptSecret, sha256Hex } from "../src/lib/crypto";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { normalizePrefix } from "../src/lib/storage";
import {
  checkRateLimit,
  hasPathTraversal,
  isValidEmail,
  isValidEnum,
  parseFiniteNumber,
  parseJsonBody,
  resetRateLimitsForTests,
  sanitizeHttpUrl,
  validateBucketName,
  validateDomainHostname,
  validateIamRoleArn,
  validateLeadPayload,
  validateLedgerInput,
  validateR2EndpointUrl,
  validateUploadContentType,
} from "../src/lib/validation";

test("sanitizeHttpUrl blocks javascript and data URIs", () => {
  assert.equal(sanitizeHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeHttpUrl("vbscript:msgbox(1)"), null);
  assert.equal(sanitizeHttpUrl(""), "");
  assert.equal(sanitizeHttpUrl("  "), "");
});

test("sanitizeHttpUrl normalizes safe http/https URLs", () => {
  assert.equal(
    sanitizeHttpUrl("ateliernoir.studio"),
    "https://ateliernoir.studio/"
  );
  assert.equal(
    sanitizeHttpUrl("https://kestrelhouse.com/galleries"),
    "https://kestrelhouse.com/galleries"
  );
  assert.equal(
    sanitizeHttpUrl("http://localhost:3333"),
    "http://localhost:3333/"
  );
});

test("isValidEmail validates basic studio email addresses", () => {
  assert.equal(isValidEmail("director@atelier.studio"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing@tld"), false);
});

test("validateLeadPayload rejects missing fields, bad emails, and unsafe URLs", () => {
  const missing = validateLeadPayload({ studioName: "Only Name" }, "BOOK_CONSULTATION");
  assert.equal(missing.ok, false);

  const badEmail = validateLeadPayload(
    {
      studioName: "Studio X",
      contactName: "Alex",
      contactEmail: "bad-email",
    },
    "BOOK_CONSULTATION"
  );
  assert.equal(badEmail.ok, false);

  const xssUrl = validateLeadPayload(
    {
      studioName: "Studio X",
      contactName: "Alex",
      contactEmail: "alex@studiox.com",
      currentWebsiteUrl: "javascript:alert(document.cookie)",
    },
    "BOOK_CONSULTATION"
  );
  assert.equal(xssUrl.ok, false);

  const valid = validateLeadPayload(
    {
      studioName: "Northlight Studio",
      contactName: "Mina",
      contactEmail: "mina@northlight.studio",
      currentWebsiteUrl: "northlight.studio",
      estimatedStorageTb: "14",
    },
    "BOOK_CONSULTATION"
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.currentWebsiteUrl, "https://northlight.studio/");
    assert.equal(valid.data.estimatedStorageTb, 14);
    assert.equal(valid.data.stage, "DISCOVERY_SCHEDULED");
  }
});

test("checkRateLimit enforces maxRequests within window", () => {
  resetRateLimitsForTests();
  for (let i = 0; i < 3; i++) {
    const res = checkRateLimit("ip-1", 3, 60_000);
    assert.equal(res.allowed, true);
  }
  const blocked = checkRateLimit("ip-1", 3, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
});

test("getSessionAuthContext fails closed when unauthenticated (ignores spoofed headers)", async () => {
  const req = new NextRequest("http://localhost:3333/api/tenants/ten_demo", {
    headers: {
      "x-razorbill-role": "RAZORBILL_SUPER_ADMIN",
      "x-razorbill-actor": "spoofed",
    },
  });
  const ctx = await getSessionAuthContext(req);
  assert.equal(ctx, null);
});

test("hashPassword and verifyPassword securely validate scrypt digests", async () => {
  const hash = await hashPassword("Sup3rS3cret!Studio");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(await verifyPassword("Sup3rS3cret!Studio", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});

test("encryptSecret and decryptSecret round-trip client AWS/R2 credentials", () => {
  const secret = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(encrypted.split(".").length, 3);
  assert.equal(decryptSecret(encrypted), secret);
  assert.equal(sha256Hex("abc").length, 64);
});

test("normalizePrefix trims leading slashes and guarantees trailing slash", () => {
  assert.equal(normalizePrefix("/tenants/studio-a"), "tenants/studio-a/");
  assert.equal(normalizePrefix("tenants/studio-a/"), "tenants/studio-a/");
  assert.equal(normalizePrefix("   "), "");
});

test("decryptSecret rejects tampered or short GCM auth tags and IVs", () => {
  const encrypted = encryptSecret("secret-value");
  const [ivB64, , dataB64] = encrypted.split(".");
  const shortTag = Buffer.alloc(4, 1).toString("base64url");
  assert.throws(() => decryptSecret(`${ivB64}.${shortTag}.${dataB64}`), /header lengths/i);
  const shortIv = Buffer.alloc(8, 1).toString("base64url");
  const fullTag = Buffer.alloc(16, 1).toString("base64url");
  assert.throws(() => decryptSecret(`${shortIv}.${fullTag}.${dataB64}`), /header lengths/i);
});

test("validateR2EndpointUrl blocks SSRF internal, loopback, metadata, and non-HTTPS URLs", () => {
  assert.equal(validateR2EndpointUrl("http://169.254.169.254/latest/meta-data"), null);
  assert.equal(validateR2EndpointUrl("https://169.254.169.254"), null);
  assert.equal(validateR2EndpointUrl("https://127.0.0.1:8080"), null);
  assert.equal(validateR2EndpointUrl("https://localhost:9000"), null);
  assert.equal(validateR2EndpointUrl("https://10.0.0.5"), null);
  assert.equal(validateR2EndpointUrl("https://192.168.1.10"), null);
  assert.equal(validateR2EndpointUrl("https://internal.service.local"), null);
  assert.equal(validateR2EndpointUrl("http://abc123.r2.cloudflarestorage.com"), null);
  assert.equal(
    validateR2EndpointUrl("https://abc123.r2.cloudflarestorage.com/extra"),
    "https://abc123.r2.cloudflarestorage.com"
  );
});

test("storage and domain validators reject traversal, bad bucket names, and bad ARNs", () => {
  assert.equal(hasPathTraversal("tenants/studio/../secret"), true);
  assert.equal(hasPathTraversal("tenants/studio/albums/"), false);
  assert.equal(validateBucketName("My_Bad_Bucket"), null);
  assert.equal(validateBucketName("valid-studio-bucket-01"), "valid-studio-bucket-01");
  assert.equal(validateIamRoleArn("arn:aws:s3:::bucket"), null);
  assert.equal(
    validateIamRoleArn("arn:aws:iam::123456789012:role/RazorbillVault"),
    "arn:aws:iam::123456789012:role/RazorbillVault"
  );
  assert.equal(validateDomainHostname("galleries.studio.com"), "galleries.studio.com");
  assert.equal(validateDomainHostname("not a domain"), null);
});

test("validateUploadContentType blocks active script/HTML MIME types", () => {
  assert.equal(validateUploadContentType("text/html"), null);
  assert.equal(validateUploadContentType("image/svg+xml"), null);
  assert.equal(validateUploadContentType("application/javascript"), null);
  assert.equal(validateUploadContentType("image/jpeg; charset=utf-8"), "image/jpeg");
  assert.equal(validateUploadContentType("image/x-adobe-dng"), "image/x-adobe-dng");
});

test("parseFiniteNumber, isValidEnum, parseJsonBody, and checkSameOrigin behave safely", async () => {
  assert.equal(parseFiniteNumber("NaN", { min: 0 }), null);
  assert.equal(parseFiniteNumber(Infinity, { min: 0 }), null);
  assert.equal(parseFiniteNumber(12.5, { integer: true }), null);
  assert.equal(parseFiniteNumber("500", { min: 100, integer: true }), 500);
  assert.equal(isValidEnum("ACTIVE", ["ACTIVE", "SUSPENDED"] as const), true);
  assert.equal(isValidEnum("BOGUS", ["ACTIVE", "SUSPENDED"] as const), false);

  const badReq = new NextRequest("http://localhost:3333/api/test", {
    method: "POST",
    body: "{not-json",
    headers: { "content-type": "application/json" },
  });
  const parsed = await parseJsonBody(badReq);
  assert.equal(parsed.ok, false);

  const crossOriginReq = new NextRequest("http://localhost:3333/api/test", {
    method: "POST",
    headers: {
      host: "localhost:3333",
      origin: "https://evil.example.com",
    },
  });
  const originRes = checkSameOrigin(crossOriginReq);
  assert.equal(originRes?.status, 403);
});

test("validateLedgerInput normalizes expenses as negative and validates enums", () => {
  const rev = validateLedgerInput({
    studioName: "Studio Nord",
    description: "Initial retainer",
    entryType: "CONTRACT_REVENUE",
    amountUsd: 4500,
    status: "SETTLED",
  });
  assert.equal(rev.ok, true);
  if (rev.ok) {
    assert.equal(rev.data.signedAmount, 4500);
  }

  const exp = validateLedgerInput({
    studioName: "Studio Nord",
    description: "CloudFront setup",
    entryType: "INFRA_EXPENSE",
    amountUsd: 250,
    status: "PENDING",
  });
  assert.equal(exp.ok, true);
  if (exp.ok) {
    assert.equal(exp.data.signedAmount, -250);
  }

  assert.equal(
    validateLedgerInput({
      studioName: "Studio Nord",
      description: "Bad type",
      entryType: "UNKNOWN",
      amountUsd: 100,
      status: "SETTLED",
    }).ok,
    false
  );
  assert.equal(
    validateLedgerInput({
      studioName: "Studio Nord",
      description: "Zero",
      entryType: "CONTRACT_REVENUE",
      amountUsd: 0,
      status: "SETTLED",
    }).ok,
    false
  );
});
