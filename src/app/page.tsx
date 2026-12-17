import Link from "next/link";
import { ArrowRight, Check, Lock, Sparkles, UploadCloud, Users } from "lucide-react";
import { ConceptPreview } from "@/components/ConceptPreview";
import { HeroVaultMonolith3D, StackLayers3D } from "@/components/Monochrome3D";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

export default function HomePage() {
  return (
    <PublicShell>
      {/* Hero Section: Clean whitespace + crystal-clear value proposition */}
      <section className="border-b border-hairline bg-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
              For Photography Studios
            </p>

            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-obsidian sm:text-5xl lg:leading-[1.08]">
              Your studio&apos;s own website. Our private photo vault underneath.
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-ash sm:text-lg">
              Outgrowing generic gallery apps? Razorbill builds your custom
              branded website and runs the private cloud storage, fast client
              galleries, and team permissions behind the scenes.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/book-consultation"
                className="inline-flex items-center gap-2 rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white transition hover:bg-charcoal"
              >
                Book a Consultation
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-2 rounded-full border border-mist bg-white px-6 py-3 text-xs font-medium text-obsidian transition hover:border-obsidian"
              >
                See How It Works
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ash">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-obsidian" />
                100% your brand &amp; domain
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-obsidian" />
                Private cloud photo storage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-obsidian" />
                Custom-scoped to your studio
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroVaultMonolith3D />
          </div>
        </div>
      </section>

      {/* Simple 3-Step Concept Strip (30% Black Framing) */}
      <section className="border-b border-zinc-800 bg-obsidian text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
              The Concept in 10 Seconds
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Everything clients see is yours. Everything heavy is ours.
            </h2>
          </div>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            <div className="border-t border-zinc-800 pt-5">
              <span className="text-xs font-medium text-zinc-400">Step 01</span>
              <h3 className="mt-2 text-lg font-semibold">
                Your Own Branded Website
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                No shared gallery templates. We build a clean website and
                client portal matched to your studio&apos;s style and domain.
              </p>
            </div>
            <div className="border-t border-zinc-800 pt-5">
              <span className="text-xs font-medium text-zinc-400">Step 02</span>
              <h3 className="mt-2 text-lg font-semibold">
                Your Own Private Photo Vault
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Your photos are stored in a private cloud bucket reserved just
                for your studio—never public and never mixed with others.
              </p>
            </div>
            <div className="border-t border-zinc-800 pt-5">
              <span className="text-xs font-medium text-zinc-400">Step 03</span>
              <h3 className="mt-2 text-lg font-semibold">
                Fast, Protected Client Delivery
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Clients open galleries quickly from anywhere using private
                links that automatically expire for peace of mind.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 3D Layer Explainer + Live Concept Preview */}
      <section className="border-b border-hairline bg-white py-20">
        <div className="mx-auto max-w-6xl space-y-14 px-4 sm:px-6 lg:px-8">
          <div>
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
                See the Difference
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-obsidian">
                One platform, two cleanly separated layers
              </h2>
            </div>
            <ConceptPreview />
          </div>

          <div>
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
                How It Connects
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-obsidian">
                Slide through how your studio runs on Razorbill
              </h2>
            </div>
            <StackLayers3D />
          </div>
        </div>
      </section>

      {/* 4 Simple Benefits (50% White + 20% Grey) */}
      <section className="border-b border-hairline bg-alabaster py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
                Built for Growing Studios
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-obsidian">
                Simple for your team. Safe for your archives.
              </h2>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-obsidian hover:underline"
            >
              View all services
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2">
            {[
              {
                icon: Sparkles,
                title: "Custom-Built Around Your Brand",
                body: "Every studio looks different. We design your public site and client galleries to match your exact identity.",
              },
              {
                icon: Lock,
                title: "Strictly Private Photo Storage",
                body: "Zero public links or shared folders. Only approved clients and team members can view or download albums.",
              },
              {
                icon: Users,
                title: "Clear Roles for Your Whole Team",
                body: "Give photographers, editors, and producers only the permissions they need—all managed in one place.",
              },
              {
                icon: UploadCloud,
                title: "Smooth Migration & Daily Backups",
                body: "We move your existing terabytes safely from old tools and keep automated backups running quietly.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-hairline bg-white p-7 transition hover:border-obsidian"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-alabaster text-obsidian">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-5 text-lg font-semibold text-obsidian">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ash">
                    {item.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Calm CTA Section */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-obsidian px-8 py-12 text-white shadow-monolith sm:px-12">
            <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <div className="flex items-center gap-3">
                  <RazorbillLogo
                    surface="dark"
                    variant="mark"
                    className="h-7 w-auto"
                    alt="Razorbill Mark"
                  />
                  <span className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
                    Tailored to Your Studio
                  </span>
                </div>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                  No fixed plans. We scope everything around your studio.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  Book a short call to tell us about your team size, storage
                  needs, and website goals. We&apos;ll design a setup that fits.
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                <Link
                  href="/book-consultation"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-medium text-obsidian transition hover:bg-zinc-200"
                >
                  Request a Custom Solution
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-700 px-6 py-3 text-xs font-medium text-white transition hover:border-white"
                >
                  Contact Us
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
