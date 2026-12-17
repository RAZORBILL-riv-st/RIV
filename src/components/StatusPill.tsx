import React from "react";

export function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  const isSolidBlack =
    s === "ACTIVE" ||
    s === "PUBLISHED" ||
    s === "LAUNCHED" ||
    s === "SETTLED" ||
    s === "VERIFIED" ||
    s === "RESOLVED" ||
    s === "ALLOWED" ||
    s === "CONVERTED";

  const isAlertOutline =
    s === "SUSPENDED" ||
    s === "PENDING_DELETION" ||
    s === "DENIED" ||
    s === "CRITICAL" ||
    s === "REVOKED" ||
    s === "LOCKED";

  if (isSolidBlack) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded bg-obsidian px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
        <span className="h-1.5 w-1.5 rounded-full bg-white" />
        {s.replace(/_/g, " ")}
      </span>
    );
  }

  if (isAlertOutline) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-obsidian bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-obsidian">
        <span className="h-1.5 w-1.5 bg-obsidian" />
        {s.replace(/_/g, " ")}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-mist bg-alabaster px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-charcoal">
      <span className="h-1.5 w-1.5 rounded-full bg-slate" />
      {s.replace(/_/g, " ")}
    </span>
  );
}

