# Security Architecture & Policy

## Core Security Controls

- **Fail-Closed Session Authentication**: Sessions use 256-bit opaque tokens stored as SHA-256 digests in PostgreSQL (`auth_sessions`) and delivered via `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production). Unauthenticated requests return `401`.
- **Tenant Isolation & RBAC**:
  - `requireInternalOps` restricts `/api/ops/*` and `/api/platform/monitoring` (`GET`) to `RAZORBILL_SUPER_ADMIN` and `RAZORBILL_OPS_MANAGER`.
  - `requirePlatformSuperAdmin` restricts tenant provisioning, lifecycle mutations, and backup/restore operations to `RAZORBILL_SUPER_ADMIN`.
  - `requireTenantScope` enforces strict `scopedTenantId` matching for `STUDIO_TENANT_ADMIN` and blocks studio APIs when a tenant is `SUSPENDED` or `PENDING_DELETION`.
- **Credential Encryption at Rest**: Client AWS S3 and Cloudflare R2 access/secret keys are encrypted with AES-256-GCM using `RAZORBILL_ENCRYPTION_KEY`, enforcing 12-byte IVs and 16-byte authentication tags (`authTagLength: 16`). Secrets are stripped before returning tenant records to clients (`sanitizeTenantForClient`).
- **CSRF & Origin Protection**: State-changing API handlers validate browser `Origin` headers against the target host (`checkSameOrigin`).
- **SSRF, Traversal & Upload Hardening**:
  - Custom R2 endpoints require `https://` and block loopback, link-local/metadata (`169.254.169.254`), and RFC 1918 private network addresses (`validateR2EndpointUrl`).
  - Storage key prefixes and backup paths are validated against `..` traversal and root-containment checks.
  - Direct presigned uploads block active script/HTML MIME types (`text/html`, `image/svg+xml`, `application/javascript`).
- **Security Headers**: Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy` are configured in `next.config.ts`.

## Reporting a Vulnerability

Please do not open public GitHub issues for security vulnerabilities. Contact the Razorbill engineering team directly with reproduction steps and impact details.
