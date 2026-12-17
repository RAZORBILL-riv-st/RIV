import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

function buildCsp(isDevServer: boolean): string {
  const scriptSrc = isDevServer
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'";

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.amazonaws.com https://*.r2.cloudflarestorage.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export default function createNextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  const baseHeaders = [
    { key: "Content-Security-Policy", value: buildCsp(isDevServer) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
  ];

  if (isDevServer) {
    baseHeaders.push({
      key: "Cache-Control",
      value: "no-store, must-revalidate",
    });
  }

  return {
    distDir: isDevServer ? ".next-dev" : ".next",
    poweredByHeader: false,
    outputFileTracingIncludes: {
      "/api/**": ["./db/schema.sql"],
    },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: baseHeaders,
        },
      ];
    },
  };
}
