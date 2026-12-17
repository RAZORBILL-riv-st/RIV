"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import React, { useState } from "react";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

export default function BookConsultationPage() {
  const [form, setForm] = useState({
    studioName: "",
    contactName: "",
    contactEmail: "",
    currentWebsiteUrl: "",
    studioSize: "6-15 Photographers",
    expectedMonthlyTraffic: "50,000 - 150,000 gallery views/mo",
    estimatedStorageTb: "8",
    preferredSlot: "Thu, Nov 19 · 14:00 UTC",
    discoveryNotes: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/public/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          estimatedStorageTb: Number(form.estimatedStorageTb) || 4,
          sourceChannel: "BOOK_CONSULTATION",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Unable to book consultation");
      }
      setCreatedId(data.lead?.id ?? "logged");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicShell>
      <section className="bg-white py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            {/* Left Summary */}
            <div className="lg:col-span-5">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
                Custom Consultation
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-obsidian sm:text-4xl">
                Tell us about your studio
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-ash">
                We don&apos;t use fixed pricing tiers. Share a few details about
                your team and photo storage needs, and we&apos;ll prepare a
                tailored plan for your studio.
              </p>

              <div className="mt-8 space-y-5 border-t border-hairline pt-6">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                  <div>
                    <h2 className="text-sm font-semibold text-obsidian">
                      Short 30–45 Minute Call
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ash">
                      We review your current site, gallery traffic, and how much
                      archive space you need.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                  <div>
                    <h2 className="text-sm font-semibold text-obsidian">
                      Clear Custom Scope
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ash">
                      After the call, you receive a plain-language proposal and
                      launch timeline built for your studio.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Clean Form */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-hairline bg-paper p-6 sm:p-8">
                {createdId ? (
                  <div className="space-y-5 py-6" role="status" aria-live="polite">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-obsidian text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs text-slate">Reference: {createdId}</p>
                      <h2 className="mt-1 text-2xl font-semibold text-obsidian">
                        Consultation Request Received
                      </h2>
                      <p className="mt-2 text-sm text-ash">
                        Thank you. Your studio details for{" "}
                        <strong className="text-obsidian">
                          {form.studioName}
                        </strong>{" "}
                        have been saved to our CRM so our team can prepare for
                        your call.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <Link
                        href="/ops"
                        className="inline-flex items-center gap-2 rounded-full bg-obsidian px-5 py-2.5 text-xs font-medium text-white hover:bg-charcoal"
                      >
                        View in RIV Workspace
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatedId(null);
                          setForm({
                            ...form,
                            studioName: "",
                            contactName: "",
                            contactEmail: "",
                            currentWebsiteUrl: "",
                            discoveryNotes: "",
                          });
                        }}
                        className="rounded-full border border-hairline bg-white px-5 py-2.5 text-xs font-medium text-obsidian hover:border-obsidian"
                      >
                        Book Another
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="flex items-center justify-between border-b border-hairline pb-4">
                      <RazorbillLogo
                        surface="light"
                        variant="wordmark"
                        className="h-8 w-auto"
                      />
                      <span className="text-xs text-slate">
                        Step 1 of 1
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="consult-studio-name"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Studio Name <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="consult-studio-name"
                          required
                          aria-required="true"
                          type="text"
                          value={form.studioName}
                          onChange={(e) =>
                            setForm({ ...form, studioName: e.target.value })
                          }
                          placeholder="e.g. Luma Atelier"
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="consult-website"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Current Website
                        </label>
                        <input
                          id="consult-website"
                          type="url"
                          value={form.currentWebsiteUrl}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              currentWebsiteUrl: e.target.value,
                            })
                          }
                          placeholder="https://yourstudio.com"
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="consult-contact-name"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Your Name <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="consult-contact-name"
                          required
                          aria-required="true"
                          type="text"
                          autoComplete="name"
                          value={form.contactName}
                          onChange={(e) =>
                            setForm({ ...form, contactName: e.target.value })
                          }
                          placeholder="Full name"
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="consult-email"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Email Address <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="consult-email"
                          required
                          aria-required="true"
                          type="email"
                          autoComplete="email"
                          value={form.contactEmail}
                          onChange={(e) =>
                            setForm({ ...form, contactEmail: e.target.value })
                          }
                          placeholder="you@yourstudio.com"
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="consult-team-size"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Team Size
                        </label>
                        <select
                          id="consult-team-size"
                          value={form.studioSize}
                          onChange={(e) =>
                            setForm({ ...form, studioSize: e.target.value })
                          }
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        >
                          <option>3-5 Photographers</option>
                          <option>6-15 Photographers</option>
                          <option>16-35 Photographers</option>
                          <option>35+ Multi-Location Group</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="consult-traffic"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Monthly Traffic
                        </label>
                        <select
                          id="consult-traffic"
                          value={form.expectedMonthlyTraffic}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              expectedMonthlyTraffic: e.target.value,
                            })
                          }
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        >
                          <option>10,000 - 50,000 gallery views/mo</option>
                          <option>50,000 - 150,000 gallery views/mo</option>
                          <option>150,000 - 400,000 gallery views/mo</option>
                          <option>400,000+ high-concurrency</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="consult-storage"
                          className="block text-xs font-medium text-charcoal"
                        >
                          Storage Needed (TB)
                        </label>
                        <input
                          id="consult-storage"
                          type="number"
                          min="1"
                          step="0.5"
                          value={form.estimatedStorageTb}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              estimatedStorageTb: e.target.value,
                            })
                          }
                          className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="consult-slot"
                        className="block text-xs font-medium text-charcoal"
                      >
                        Preferred Call Time
                      </label>
                      <select
                        id="consult-slot"
                        value={form.preferredSlot}
                        onChange={(e) =>
                          setForm({ ...form, preferredSlot: e.target.value })
                        }
                        className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                      >
                        <option>Thu, Nov 19 · 14:00 UTC</option>
                        <option>Fri, Nov 20 · 16:30 UTC</option>
                        <option>Mon, Nov 23 · 10:00 UTC</option>
                        <option>Tue, Nov 24 · 18:00 UTC</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="consult-notes"
                        className="block text-xs font-medium text-charcoal"
                      >
                        What would you like to improve?
                      </label>
                      <textarea
                        id="consult-notes"
                        rows={3}
                        value={form.discoveryNotes}
                        onChange={(e) =>
                          setForm({ ...form, discoveryNotes: e.target.value })
                        }
                        placeholder="Share what you use today, how you deliver galleries, or any migration goals..."
                        className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                      />
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-lg border border-obsidian bg-white px-3.5 py-2.5 text-xs text-obsidian"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white transition hover:bg-charcoal disabled:opacity-50"
                    >
                      {submitting
                        ? "Booking Consultation..."
                        : "Request a Custom Solution"}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
