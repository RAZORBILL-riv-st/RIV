"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  DollarSign,
  FolderKanban,
  Globe,
  Lock,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { useRazorbillAuth } from "./AuthContextProvider";
import { RazorbillLogo } from "./RazorbillLogo";

const OPS_NAV = [
  { href: "/ops", label: "Leads & Consultations", icon: Users },
  { href: "/ops/projects", label: "Project Delivery", icon: FolderKanban },
  { href: "/ops/ledger", label: "Ledger & Support", icon: DollarSign },
];

const PLATFORM_NAV = [
  { href: "/platform", label: "Studio Accounts", icon: Building2 },
  { href: "/platform/monitoring", label: "Health, Backups & Logs", icon: Activity },
];

export function InternalShell({
  systemTitle,
  systemBadge,
  children,
}: {
  systemTitle: string;
  systemBadge: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { identity, loading, authenticated, logout } = useRazorbillAuth();
  const [pgConnected, setPgConnected] = useState<boolean | null>(null);
  const [dbProvider, setDbProvider] = useState<"supabase" | "postgresql">("supabase");

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => {
        setPgConnected(Boolean(data?.postgres?.connected));
        if (data?.postgres?.provider === "postgresql") {
          setDbProvider("postgresql");
        } else {
          setDbProvider("supabase");
        }
      })
      .catch(() => setPgConnected(false));
  }, [pathname]);

  async function handleSignOut() {
    await logout();
    router.push("/riv-login");
  }

  return (
    <div className="min-h-screen bg-paper text-obsidian flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-obsidian focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Left Sidebar */}
      <aside className="w-full shrink-0 border-b border-zinc-800 bg-obsidian text-white lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex h-16 items-center justify-between border-b border-zinc-800 px-5">
          <Link href="/" className="flex items-center">
            <RazorbillLogo
              surface="dark"
              variant="wordmark"
              className="h-8 w-auto"
            />
          </Link>
        </div>

        <div className="p-4 space-y-6">
          <div>
            <div className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              RIV Operations
            </div>
            <nav aria-label="RIV Workspace navigation" className="space-y-1">
              {OPS_NAV.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-white text-obsidian"
                        : "text-zinc-300 hover:bg-charcoal hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div>
            <div className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Platform Core
            </div>
            <nav aria-label="Platform Core navigation" className="space-y-1">
              {PLATFORM_NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href === "/platform" &&
                    pathname.startsWith("/platform/tenants"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-white text-obsidian"
                        : "text-zinc-300 hover:bg-charcoal hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-zinc-800 pt-4">
            <Link
              href="/riv-login"
              className="flex items-center justify-between rounded-lg border border-zinc-800 bg-charcoal/60 px-3 py-2 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <span>RIV Login</span>
              <span className="text-[11px] text-zinc-400">↗</span>
            </Link>
            <Link
              href="/"
              className="flex items-center justify-between rounded-lg border border-zinc-800 bg-charcoal/60 px-3 py-2.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Globe className="h-3.5 w-3.5" />
                Public Website
              </span>
              <span className="text-[11px] text-zinc-400">↗</span>
            </Link>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-charcoal/50 p-3.5 text-xs text-zinc-400 space-y-2">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-[11px] font-medium text-zinc-300">
                System Status
              </span>
              <RazorbillLogo
                surface="dark"
                variant="mark"
                className="h-4 w-auto opacity-85"
                alt="Razorbill Runtime Mark"
              />
            </div>
            <div className="flex items-center justify-between">
              <span>{dbProvider === "supabase" ? "Supabase" : "Database"}</span>
              <span className="inline-flex items-center gap-1.5 text-white">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    pgConnected === true
                      ? "bg-white"
                      : pgConnected === false
                        ? "bg-zinc-600"
                        : "bg-zinc-400"
                  }`}
                />
                {pgConnected === true
                  ? "Connected"
                  : pgConnected === false
                    ? "Offline"
                    : "Checking"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Storage</span>
              <span className="text-zinc-300">BYO S3 / R2</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-hairline bg-white px-4 py-3.5 sm:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <RazorbillLogo
                surface="light"
                variant="mark"
                className="hidden h-7 w-auto sm:block"
                alt="Razorbill Emblem"
              />
              <div>
                <p className="text-xs text-slate">{systemBadge}</p>
                <h1 className="text-lg font-semibold tracking-tight text-obsidian">
                  {systemTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {identity ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-paper px-3 py-1 text-xs font-medium text-obsidian">
                    <ShieldCheck className="h-3.5 w-3.5 text-obsidian" />
                    {identity.label}
                  </span>
                  <span className="rounded-full bg-obsidian px-2.5 py-1 font-mono text-[10px] font-medium text-white">
                    {identity.role}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 rounded-lg border border-mist bg-white px-3 py-1.5 text-xs font-medium text-obsidian hover:border-obsidian"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <Link
                  href="/riv-login"
                  className="inline-flex items-center gap-1.5 rounded-full bg-obsidian px-4 py-1.5 text-xs font-medium text-white hover:bg-charcoal"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Sign In via RIV Login
                </Link>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-8">
          {loading ? (
            <div className="rounded-xl border border-hairline bg-white p-8 text-center text-sm text-ash">
              Verifying RIV session...
            </div>
          ) : !authenticated ? (
            <div className="mx-auto max-w-md rounded-2xl border border-obsidian bg-white p-8 text-center shadow-card">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-obsidian text-white">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-obsidian">
                RIV Software Authentication Required
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-ash">
                Sign in with your Razorbill or Studio Admin credentials to access
                live Supabase operations and client storage integrations.
              </p>
              <Link
                href="/riv-login"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-obsidian px-6 py-2.5 text-xs font-medium text-white hover:bg-charcoal"
              >
                Go to RIV Login
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
