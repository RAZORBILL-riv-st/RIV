import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ConceptPreview } from "@/components/ConceptPreview";
import { StackLayers3D } from "@/components/Monochrome3D";
import { PublicShell } from "@/components/PublicShell";

const STEPS = [
  {
    step: "01",
    title: "Discovery Call",
    detail:
      "We learn about your studio, current website, monthly gallery traffic, and how many terabytes of photos you store.",
  },
  {
    step: "02",
    title: "Custom Plan & Proposal",
    detail:
      "You get a clear project plan covering your custom website design, storage capacity, and migration timeline—no surprise pricing.",
  },
  {
    step: "03",
    title: "Brand Setup & Vault Provisioning",
    detail:
      "We collect your logo and brand assets, set up your dedicated private cloud vault, and connect your custom domain.",
  },
  {
    step: "04",
    title: "Review & Launch",
    detail:
      "Your team tests the galleries, signs off on the final site, and goes live—with automated backups and ongoing support.",
  },
];

export default function HowItWorksPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            How It Works
          </p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-obsidian sm:text-5xl">
            From first conversation to your studio&apos;s live gallery platform.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ash">
            We handle the technical setup so your photographers can focus on
            shooting and delivering great work.
          </p>
        </div>
      </section>

      <section className="border-b border-hairline bg-white py-16">
        <div className="mx-auto max-w-5xl space-y-12 px-4 sm:px-6 lg:px-8">
          <ConceptPreview />
          <StackLayers3D />
        </div>
      </section>

      <section className="bg-alabaster py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold tracking-tight text-obsidian">
            Four Simple Steps to Launch
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-hairline bg-white p-6"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-obsidian text-xs font-semibold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-obsidian">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ash">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <Link
              href="/book-consultation"
              className="inline-flex items-center gap-2 rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white hover:bg-charcoal"
            >
              Book a Consultation
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
