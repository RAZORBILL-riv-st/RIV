import crypto from "node:crypto";

const ENCRYPTION_ALGO = "aes-256-gcm";

function resolveEncryptionKey(): Buffer {
  const raw = process.env.RAZORBILL_ENCRYPTION_KEY?.trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      if (process.env.NODE_ENV === "production" && /^0+$/.test(raw)) {
        throw new Error(
          "RAZORBILL_ENCRYPTION_KEY must not be the all-zero placeholder in production."
        );
      }
      return Buffer.from(raw, "hex");
    }
    if (/^[A-Za-z0-9+/=]+$/.test(raw)) {
      const base64Buf = Buffer.from(raw, "base64");
      if (base64Buf.length === 32) {
        if (
          process.env.NODE_ENV === "production" &&
          base64Buf.every((b) => b === 0)
        ) {
          throw new Error(
            "RAZORBILL_ENCRYPTION_KEY must not be an all-zero key in production."
          );
        }
        return base64Buf;
      }
    }
    return crypto.createHash("sha256").update(raw).digest();
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "RAZORBILL_ENCRYPTION_KEY is required in production to encrypt client storage credentials."
    );
  }

  // Development fallback derived from DATABASE_URL so local dev works without extra setup
  const seed = process.env.DATABASE_URL ?? "razorbill-local-dev-key";
  return crypto.createHash("sha256").update(`razorbill-enc:${seed}`).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64) {
    throw new Error("Invalid encrypted secret payload");
  }

  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  // Enforce standard 96-bit IV and 128-bit GCM auth tag to prevent short-tag forgery
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted secret header lengths");
  }

  const key = resolveEncryptionKey();
  const decipher = crypto.createDecipheriv(ENCRYPTION_ALGO, key, iv, {
    authTagLength: 16,
  });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
