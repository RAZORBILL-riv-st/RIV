import Link from "next/link";
import { ArrowRight, Cloud, Globe, RefreshCw, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";

const SERVICES = [
  {
    icon: Globe,
    title: "Custom Studio Website & Client Galleries",
    description:
      "We design and launch a dedicated website on your own domain, complete with private proofing and download galleries tailored to your studio style.",
    points: [
      "Your custom domain, logo, and typography",
      "Simple client proofing and full-resolution downloads",
      "Works smoothly on desktop and mobile",
    ],
  },
  {
    icon: Cloud,
    title: "Private Cloud Vault & Fast Delivery",
    description:
      "Your studio's images live in dedicated, private cloud storage—never public. Clients view photos rapidly through secure, temporary access links.",
    points: [
      "Private cloud storage reserved for your studio",
      "Fast global loading for large client galleries",
      "Temporary links that expire automatically",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Team Accounts & Role Permissions",
    description:
      "Keep photographers, retouchers, producers, and studio managers organized with clear roles so everyone only accesses what they need.",
    points: [
      "Separate permissions for uploading, editing, and publishing",
      "Clear tracking of studio activity",
      "Daily backups and instant recovery options",
    ],
  },
  {
    icon: RefreshCw,
    title: "Hands-Off Migration & Ongoing Care",
    description:
      "Moving from another gallery platform or scattered cloud drives? Our team migrates your archives cleanly and stays on hand for ongoing support.",
    points: [
      "Safe transfer of existing multi-terabyte archives",
      "Domain & SSL setup handled for you",
      "Direct support whenever your studio needs changes",
    ],
  },
];

export default function ServicesPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            Services
          </p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-obsidian sm:text-5xl">
            Everything your studio needs to store, protect, and deliver photos.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ash">
            Every project is custom-scoped around your team size, storage
            volume, and website goals—so you never pay for features you don&apos;t
            use.
          </p>
          <div className="mt-8">
            <Link
              href="/book-consultation"
              className="inline-flex items-center gap-2 rounded-full bg-obsidian px-6 py-3 text-xs font-medium text-white hover:bg-charcoal"
            >
              Request a Custom Solution
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-alabaster py-16">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
          {SERVICES.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.title}
                className="flex flex-col justify-between rounded-2xl border border-hairline bg-white p-8"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-obsidian text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-5 text-xl font-semibold text-obsidian">
                    {svc.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-ash">
                    {svc.description}
                  </p>
                </div>

                <ul className="mt-6 space-y-2 border-t border-hairline pt-5 text-sm text-charcoal">
                  {svc.points.map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-obsidian" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </PublicShell>
  );
}
