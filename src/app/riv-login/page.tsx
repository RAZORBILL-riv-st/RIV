"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Lock, ShieldCheck, UserPlus } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useRazorbillAuth } from "@/components/AuthContextProvider";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

export default function RivLoginPage() {
  const router = useRouter();
  const { identity, needsInitialAdmin, authStatusError, refreshAuth } = useRazorbillAuth();

  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signinLoading, setSigninLoading] = useState(false);
  const [signinError, setSigninError] = useState<string | null>(null);

  const [signupForm, setSignupForm] = useState({
    studioName: "",
    fullName: "",
    email: "",
    password: "",
  });
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);

  useEffect(() => {
    if (needsInitialAdmin) {
      setTab("signup");
    }
  }, [needsInitialAdmin]);

  function routeUserAfterAuth(role: string, scopedTenantId: string | null) {
    if (role === "STUDIO_TENANT_ADMIN" && scopedTenantId) {
      router.push(`/platform/tenants/${scopedTenantId}`);
      return;
    }
    router.push("/ops");
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setSigninLoading(true);
    setSigninError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Invalid credentials");
      }
      const next = await refreshAuth();
      routeUserAfterAuth(
        next?.role ?? data.user?.role,
        next?.scopedTenantId ?? data.user?.scopedTenantId ?? null
      );
    } catch (err) {
      setSigninError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSigninLoading(false);
    }
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setSignupLoading(true);
    setSignupError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(signupForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Unable to complete registration");
      }
      const next = await refreshAuth();
      routeUserAfterAuth(
        next?.role ?? data.user?.role,
        next?.scopedTenantId ?? data.user?.scopedTenantId ?? null
      );
    } catch (err) {
      setSignupError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSignupLoading(false);
    }
  }

  return (
    <PublicShell>
      <section className="bg-white py-16 sm:py-24">
        <div className="mx-auto max-w-md px-4 sm:px-6">
          <div className="rounded-2xl border border-hairline bg-paper p-6 shadow-card sm:p-8">
            <div className="flex items-center justify-between border-b border-hairline pb-5">
              <RazorbillLogo
                surface="light"
                variant="wordmark"
                className="h-9 w-auto"
              />
              <span className="rounded-full bg-obsidian px-3 py-1 text-[11px] font-medium text-white">
                RIV Software
              </span>
            </div>

            {identity && (
              <div className="mt-5 flex items-center justify-between rounded-xl border border-obsidian bg-white px-4 py-3 text-xs">
                <div>
                  <p className="font-semibold text-obsidian">
                    Signed in as {identity.label}
                  </p>
                  <p className="font-mono text-[11px] text-ash">{identity.role}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    routeUserAfterAuth(identity.role, identity.scopedTenantId)
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-obsidian px-3.5 py-1.5 text-[11px] font-medium text-white"
                >
                  Open Software
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            )}

            <div className="mt-6">
              <h1 className="text-2xl font-semibold tracking-tight text-obsidian">
                RIV SignIn / SignUp
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-ash">
                Authenticate into Razorbill software to manage leads, client
                integrations, and AWS S3 / Cloudflare R2 studio vaults.
              </p>
            </div>

            {authStatusError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-obsidian bg-white px-3.5 py-3 text-xs text-obsidian"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authStatusError}</span>
              </div>
            )}

            {needsInitialAdmin && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-obsidian bg-white px-3.5 py-3 text-xs text-obsidian">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Fresh Supabase database detected. Create your primary{" "}
                  <strong>Razorbill Super Admin</strong> account below to unlock
                  the software.
                </span>
              </div>
            )}

            <div
              role="tablist"
              aria-label="RIV Login Mode"
              className="mt-6 grid grid-cols-2 rounded-full border border-hairline bg-white p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "signin"}
                onClick={() => {
                  setTab("signin");
                  setSignupError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition ${
                  tab === "signin"
                    ? "bg-obsidian text-white"
                    : "text-ash hover:text-obsidian"
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "signup"}
                onClick={() => {
                  setTab("signup");
                  setSigninError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition ${
                  tab === "signup"
                    ? "bg-obsidian text-white"
                    : "text-ash hover:text-obsidian"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                {needsInitialAdmin ? "Initial Setup" : "Sign Up"}
              </button>
            </div>

            {tab === "signin" ? (
              <form onSubmit={handleSignIn} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="riv-signin-email"
                    className="block text-xs font-medium text-charcoal"
                  >
                    Work Email
                  </label>
                  <input
                    id="riv-signin-email"
                    type="email"
                    required
                    aria-required="true"
                    autoComplete="email"
                    placeholder="you@studio.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="riv-signin-password"
                    className="block text-xs font-medium text-charcoal"
                  >
                    Password
                  </label>
                  <input
                    id="riv-signin-password"
                    type="password"
                    required
                    aria-required="true"
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                  />
                </div>

                {signinError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-obsidian bg-white px-3.5 py-2 text-xs text-obsidian"
                  >
                    {signinError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signinLoading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white transition hover:bg-charcoal disabled:opacity-50"
                >
                  {signinLoading ? "Signing In..." : "Sign In to Software"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="mt-6 space-y-4">
                {!needsInitialAdmin && (
                  <div>
                    <label
                      htmlFor="riv-signup-studio"
                      className="block text-xs font-medium text-charcoal"
                    >
                      Studio Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="riv-signup-studio"
                      type="text"
                      required
                      aria-required="true"
                      value={signupForm.studioName}
                      onChange={(e) =>
                        setSignupForm({ ...signupForm, studioName: e.target.value })
                      }
                      placeholder="e.g. Horizon Photo House"
                      className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="riv-signup-name"
                    className="block text-xs font-medium text-charcoal"
                  >
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="riv-signup-name"
                    type="text"
                    required
                    aria-required="true"
                    autoComplete="name"
                    value={signupForm.fullName}
                    onChange={(e) =>
                      setSignupForm({ ...signupForm, fullName: e.target.value })
                    }
                    placeholder="Your full name"
                    className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="riv-signup-email"
                    className="block text-xs font-medium text-charcoal"
                  >
                    Work Email <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="riv-signup-email"
                    type="email"
                    required
                    aria-required="true"
                    autoComplete="email"
                    value={signupForm.email}
                    onChange={(e) =>
                      setSignupForm({ ...signupForm, email: e.target.value })
                    }
                    placeholder="you@yourstudio.com"
                    className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="riv-signup-password"
                    className="block text-xs font-medium text-charcoal"
                  >
                    Password <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="riv-signup-password"
                    type="password"
                    required
                    aria-required="true"
                    autoComplete="new-password"
                    minLength={8}
                    value={signupForm.password}
                    onChange={(e) =>
                      setSignupForm({ ...signupForm, password: e.target.value })
                    }
                    placeholder="Minimum 8 characters"
                    className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                  />
                </div>

                {signupError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-obsidian bg-white px-3.5 py-2 text-xs text-obsidian"
                  >
                    {signupError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signupLoading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white transition hover:bg-charcoal disabled:opacity-50"
                >
                  {signupLoading
                    ? "Creating Account..."
                    : needsInitialAdmin
                      ? "Create Super Admin Account"
                      : "Create Studio Account"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
