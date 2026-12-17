"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Mail } from "lucide-react";
import React, { useState } from "react";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

export default function ContactPage() {
  const [studioName, setStudioName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/public/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studioName,
          contactName,
          contactEmail,
          discoveryNotes: message,
          sourceChannel: "CONTACT_FORM",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Unable to send message");
      setSubmittedId(data.lead?.id ?? "received");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicShell>
      <section className="bg-white py-16">
        <div className="mx-auto grid max-w-5xl gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
              Contact
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-obsidian">
              Get in touch
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ash">
              Have a question about moving your studio&apos;s galleries,
              storage sizing, or custom web setup? Send us a quick note.
            </p>

            <div className="mt-8 space-y-5 border-t border-hairline pt-6">
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-4 w-4 text-obsidian" />
                <div>
                  <p className="text-xs text-slate">Email</p>
                  <p className="text-sm font-medium text-obsidian">
                    hello@razorbill.studio
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 text-obsidian" />
                <div>
                  <p className="text-xs text-slate">Response Time</p>
                  <p className="text-sm font-medium text-obsidian">
                    Usually within 4 business hours
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-hairline bg-paper p-6 sm:p-8">
              {submittedId ? (
                <div className="space-y-4 py-6" role="status" aria-live="polite">
                  <CheckCircle2 className="h-10 w-10 text-obsidian" />
                  <h2 className="text-xl font-semibold text-obsidian">
                    Message Received
                  </h2>
                  <p className="text-sm text-ash">
                    Your inquiry ({submittedId}) has been saved and routed to
                    our team.
                  </p>
                  <Link
                    href="/ops"
                    className="inline-flex items-center gap-2 rounded-full bg-obsidian px-5 py-2.5 text-xs font-medium text-white"
                  >
                    View in RIV Workspace
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="flex items-center justify-between border-b border-hairline pb-4">
                    <RazorbillLogo
                      surface="light"
                      variant="wordmark"
                      className="h-8 w-auto"
                    />
                    <span className="text-xs text-slate">Direct Note</span>
                  </div>
                  <div>
                    <label
                      htmlFor="contact-studio-name"
                      className="block text-xs font-medium text-charcoal"
                    >
                      Studio Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="contact-studio-name"
                      required
                      aria-required="true"
                      type="text"
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      placeholder="Your studio name"
                      className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-medium text-charcoal"
                      >
                        Your Name <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="contact-name"
                        required
                        aria-required="true"
                        type="text"
                        autoComplete="name"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Full name"
                        className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-medium text-charcoal"
                      >
                        Email <span aria-hidden="true">*</span>
                      </label>
                      <input
                        id="contact-email"
                        required
                        aria-required="true"
                        type="email"
                        autoComplete="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@studio.com"
                        className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-medium text-charcoal"
                    >
                      How can we help? <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      id="contact-message"
                      required
                      aria-required="true"
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us a bit about your studio or question..."
                      className="mt-1.5 w-full rounded-lg border border-mist bg-white px-3.5 py-2.5 text-sm text-obsidian focus:border-obsidian focus:outline-none"
                    />
                  </div>
                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-lg border border-obsidian bg-white px-3.5 py-2 text-xs"
                    >
                      {errorMsg}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white hover:bg-charcoal disabled:opacity-50"
                  >
                    {submitting ? "Sending..." : "Send Message"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
