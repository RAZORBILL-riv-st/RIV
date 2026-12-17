import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { RazorbillLogo } from "@/components/RazorbillLogo";

const SOLUTIONS = [
  {
    type: "Commercial & Editorial Studios",
    headline: "Keep unreleased campaign shoots strictly private",
    points: [
      "Share time-limited review links with agencies and art directors",
      "Separate retoucher uploads from final client delivery",
      "Present galleries under a refined, luxury studio brand",
    ],
    fit: "Great for 5–40+ crew production teams",
  },
  {
    type: "Wedding & Event Collectives",
    headline: "Handle busy season downloads without slowdowns",
    points: [
      "Fast gallery loading even when hundreds of guests download at once",
      "Simple permissions for associate photographers",
      "Automatic archiving for older weddings to save space",
    ],
    fit: "Great for multi-photographer event teams",
  },
  {
    type: "Multi-Location Studio Groups",
    headline: "Manage multiple branches from one central core",
    points: [
      "Keep each branch's albums, staff, and storage clearly separated",
      "Monitor storage quotas and backups in one place",
      "Consistent quality across every studio's custom domain",
    ],
    fit: "Great for regional and multi-city studio brands",
  },
  {
    type: "Archive & Fine-Art Studios",
    headline: "Safeguard years of high-resolution work",
    points: [
      "Private cloud vault storage with scheduled backups",
      "Clean, organized shoot codes for finding past work fast",
      "Share lightweight previews while keeping originals locked",
    ],
    fit: "Great for studios with 10 TB+ photo libraries",
  },
];

export default function SolutionsPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            Solutions
          </p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-obsidian sm:text-5xl">
            Tailored setups for the way your studio works.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ash">
            Every photography business delivers work differently. We shape your
            website, storage limits, and permissions around your exact workflow.
          </p>
        </div>
      </section>

      <section className="border-b border-hairline bg-alabaster py-16">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
          {SOLUTIONS.map((sol) => (
            <div
              key={sol.type}
              className="flex flex-col justify-between rounded-2xl border border-hairline bg-white p-8"
            >
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-slate">
                  {sol.type}
                </span>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-obsidian">
                  {sol.headline}
                </h2>
                <ul className="mt-6 space-y-3 border-t border-hairline pt-5 text-sm text-charcoal">
                  {sol.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-obsidian" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-8 flex items-center justify-between border-t border-hairline pt-4">
                <span className="text-xs text-slate">{sol.fit}</span>
                <Link
                  href="/book-consultation"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-obsidian hover:underline"
                >
                  Discuss this setup
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-obsidian py-16 text-white">
        <div className="mx-auto flex max-w-5xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <RazorbillLogo
              surface="dark"
              variant="mark"
              className="hidden h-9 w-auto sm:block"
              alt="Razorbill Mark"
            />
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-400">
                Custom Scoping
              </p>
              <h2 className="mt-1 text-2xl font-semibold">
                Not sure which setup fits your studio?
              </h2>
            </div>
          </div>
          <Link
            href="/book-consultation"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-medium text-obsidian hover:bg-zinc-200"
          >
            Request a Custom Solution
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
