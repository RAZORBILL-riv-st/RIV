"use client";

import Link from "next/link";
import { ArrowRight, ChevronDown, Search } from "lucide-react";
import React, { useState } from "react";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

const FAQS = [
  {
    q: "Why isn't there a public pricing page?",
    a: "Every photography studio has a different team size, archive size (from a few terabytes to 50+ TB), and website design scope. We quote each setup after a short consultation so you only pay for what your studio actually uses.",
  },
  {
    q: "Will our clients see Razorbill's name or our studio's brand?",
    a: "They will only see your studio's brand. You get your own custom website and domain—Razorbill runs quietly underneath to handle storage, permissions, and fast gallery delivery.",
  },
  {
    q: "How are our studio's photos kept private?",
    a: "Your photos are stored in private cloud vaults that cannot be browsed publicly. Client galleries open through temporary, secure links that automatically expire after a set time.",
  },
  {
    q: "Is our studio's data kept separate from other studios?",
    a: "Yes. Every studio has its own separate storage space, album database records, and team permission rules. One studio can never view or access another studio's files.",
  },
  {
    q: "Can you move our existing photo archive from another tool?",
    a: "Yes. Our team handles migrating your existing terabytes from legacy gallery apps or cloud drives and helps keep your custom domain working smoothly.",
  },
  {
    q: "How long does it take to launch?",
    a: "Most custom studio setups go from scoping and brand setup to final sign-off and launch within 3 to 6 weeks.",
  },
];

export default function FaqPage() {
  const [search, setSearch] = useState("");
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const filtered = FAQS.filter(
    (item) =>
      item.q.toLowerCase().includes(search.toLowerCase()) ||
      item.a.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            FAQ
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-obsidian">
            Common questions, plain answers
          </h1>

          <div className="relative mt-8">
            <label htmlFor="faq-search" className="sr-only">
              Search frequently asked questions
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate" />
            <input
              id="faq-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions..."
              className="w-full rounded-full border border-mist bg-paper py-2.5 pl-10 pr-4 text-sm text-obsidian focus:border-obsidian focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      <section className="bg-alabaster py-14">
        <div className="mx-auto max-w-3xl space-y-3 px-4 sm:px-6 lg:px-8">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-hairline bg-white p-8 text-center">
              <p className="text-sm font-medium text-obsidian">
                No questions matched &ldquo;{search}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-3 rounded-full border border-mist px-4 py-1.5 text-xs font-medium text-obsidian hover:border-obsidian"
              >
                Clear search
              </button>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isOpen = openIndex === idx;
              const panelId = `faq-panel-${idx}`;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-hairline bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-6 py-4 text-left"
                  >
                    <span className="text-sm font-semibold text-obsidian sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-ash transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <div
                    id={panelId}
                    hidden={!isOpen}
                    className="border-t border-hairline bg-paper px-6 py-4 text-sm leading-relaxed text-ash"
                  >
                    {item.a}
                  </div>
                </div>
              );
            })
          )}

          <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-obsidian p-6 text-white sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <RazorbillLogo
                surface="dark"
                variant="mark"
                className="hidden h-8 w-auto sm:block"
                alt="Razorbill Mark"
              />
              <div>
                <h2 className="text-base font-semibold">Still have questions?</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Book a quick consultation and walk through your studio&apos;s
                  needs with us.
                </p>
              </div>
            </div>
            <Link
              href="/book-consultation"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-obsidian"
            >
              Book a Consultation
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
