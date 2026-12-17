import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

export default function AboutPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            About Razorbill
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-obsidian sm:text-5xl">
            Quiet, reliable technology behind busy photography studios.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-ash">
            Growing studios often hit a frustrating choice: use cookie-cutter
            gallery apps that make every studio look the same, or spend months
            trying to build cloud storage from scratch. Razorbill gives you
            the best of both—your own bespoke website up front, and a private,
            managed photo vault underneath.
          </p>
        </div>
      </section>

      <section className="border-b border-hairline bg-alabaster py-16">
        <div className="mx-auto grid max-w-4xl gap-6 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
          <div className="rounded-2xl border border-hairline bg-white p-8">
            <h2 className="text-lg font-semibold text-obsidian">
              Your Brand Comes First
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ash">
              Your clients should experience your studio&apos;s name, design,
              and domain—not a third-party platform&apos;s branding. We build
              every studio&apos;s front end to feel uniquely yours.
            </p>
          </div>
          <div className="rounded-2xl border border-hairline bg-white p-8">
            <h2 className="text-lg font-semibold text-obsidian">
              Built for Real Volume
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ash">
              Whether your team delivers 2 TB or 50 TB a year, your photos stay
              isolated in your own private cloud space with fast global
              delivery and automatic backups.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-hairline bg-white py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold tracking-tight text-obsidian">
            What You Can Expect From Us
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {[
              "Private cloud storage—never shared or publicly exposed.",
              "Custom project scoping based on what your studio actually needs.",
              "Direct onboarding and migration support from our team.",
              "Consistent backups and clear visibility into your storage usage.",
            ].map((point) => (
              <div
                key={point}
                className="flex items-start gap-3 rounded-xl border border-hairline bg-paper p-5"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-obsidian" />
                <p className="text-sm text-charcoal">{point}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-obsidian py-16 text-white">
        <div className="mx-auto flex max-w-4xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <RazorbillLogo
              surface="dark"
              variant="mark"
              className="hidden h-9 w-auto sm:block"
              alt="Razorbill Mark"
            />
            <div>
              <h2 className="text-2xl font-semibold">
                Let&apos;s talk about your studio setup
              </h2>
              <p className="mt-1.5 text-sm text-zinc-400">
                Tell us how your team delivers photos today and what you want to
                improve.
              </p>
            </div>
          </div>
          <Link
            href="/book-consultation"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-medium text-obsidian hover:bg-zinc-200"
          >
            Book a Consultation
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
