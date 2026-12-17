"use client";

import { Eye, Lock, ShieldCheck } from "lucide-react";
import React, { useState } from "react";
import { RazorbillLogo } from "./RazorbillLogo";

/**
 * Interactive 2-perspective card that makes the Razorbill model effortless to grasp:
 * Left tab: What your studio's clients see (your brand, domain, clean gallery).
 * Right tab: What Razorbill handles underneath (private vault, expiring links, team access).
 */
export function ConceptPreview() {
  const [view, setView] = useState<"client" | "vault">("client");

  return (
    <div className="rounded-2xl border border-hairline bg-white shadow-card overflow-hidden">
      {/* Switcher Header */}
      <div className="flex flex-col gap-3 border-b border-hairline bg-paper px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate">
            Interactive Example
          </p>
          <p className="text-sm font-semibold text-obsidian">
            Switch between what your clients see and what Razorbill runs
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Razorbill concept comparison"
          className="inline-flex rounded-full border border-hairline bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "client"}
            onClick={() => setView("client")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition ${
              view === "client"
                ? "bg-obsidian text-white"
                : "text-ash hover:text-obsidian"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            What Clients See
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "vault"}
            onClick={() => setView("vault")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition ${
              view === "vault"
                ? "bg-obsidian text-white"
                : "text-ash hover:text-obsidian"
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            What Razorbill Runs
          </button>
        </div>
      </div>

      {/* Preview Body */}
      {view === "client" ? (
        <div className="bg-white p-6 sm:p-10">
          <div className="mx-auto max-w-3xl rounded-xl border border-hairline bg-paper overflow-hidden">
            {/* Simulated Studio Browser Bar */}
            <div className="flex items-center justify-between border-b border-hairline bg-white px-4 py-2.5 text-xs text-slate">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-mist" />
                <span className="h-2 w-2 rounded-full bg-mist" />
                <span className="h-2 w-2 rounded-full bg-mist" />
              </div>
              <span className="rounded-full bg-alabaster px-3 py-0.5 font-mono text-[11px] text-obsidian">
                galleries.yourstudio.com/autumn-collection
              </span>
              <span className="text-[11px] text-slate">100% Your Brand</span>
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-6 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-slate">
                    Example Client Gallery
                  </p>
                  <h3 className="mt-1 text-2xl font-semibold tracking-tight text-obsidian">
                    Studio Nord — Autumn Monograph
                  </h3>
                  <p className="mt-1 text-xs text-ash">
                    Curated gallery · Approved client downloads enabled
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-obsidian px-4 py-2 text-xs font-medium text-white">
                  Download Selection
                </span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3">
                {[
                  { code: "Frame 014", aspect: "aspect-[4/3]" },
                  { code: "Frame 029", aspect: "aspect-[4/3]" },
                  { code: "Frame 042", aspect: "aspect-[4/3]" },
                ].map((frame) => (
                  <div
                    key={frame.code}
                    className={`${frame.aspect} flex items-end rounded-lg border border-hairline bg-gradient-to-b from-alabaster to-zinc-200/70 p-3`}
                  >
                    <span className="rounded bg-white/90 px-2 py-0.5 text-[10px] font-medium text-obsidian">
                      {frame.code}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs text-ash">
                Your clients see only your studio name, your domain, and fast,
                clean photo viewing—with zero third-party logos.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-obsidian p-6 text-white sm:p-10">
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <RazorbillLogo
                  surface="dark"
                  variant="mark"
                  className="h-6 w-auto"
                  alt="Razorbill Mark"
                />
                <div>
                  <p className="text-xs text-zinc-400">Managed by Razorbill</p>
                  <h3 className="text-base font-semibold text-white">
                    Private Studio Vault &amp; Access Controls
                  </h3>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-charcoal px-3 py-1 text-xs text-zinc-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Protected
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-800 bg-charcoal/70 p-4">
                <p className="text-xs text-zinc-400">Storage Isolation</p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Private Studio Bucket
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Files live in a locked cloud vault created solely for your
                  studio—never public.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-charcoal/70 p-4">
                <p className="text-xs text-zinc-400">Link Security</p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Temporary Access Links
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Gallery links automatically expire after 15–30 minutes so
                  assets stay protected.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-charcoal/70 p-4">
                <p className="text-xs text-zinc-400">Reliability</p>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  Backups &amp; Fast Edge
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Scheduled snapshots and global edge delivery keep multi-TB
                  archives snappy.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
