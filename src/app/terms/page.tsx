import { PublicShell } from "@/components/PublicShell";

export default function TermsPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            Updated November 2026
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-obsidian">
            Terms &amp; Conditions
          </h1>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-ash">
            <div>
              <h2 className="text-base font-semibold text-obsidian">
                1. Custom Scoping &amp; Statement of Work
              </h2>
              <p className="mt-2">
                Razorbill delivers bespoke studio web infrastructure and
                multi-tenant gallery provisioning governed by individually
                executed Statements of Work (SOW). No public fixed pricing
                exists; project fees, storage allocations, and delivery
                milestones are defined per studio following technical
                consultation.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                2. Project Milestones &amp; Initial Payment
              </h2>
              <p className="mt-2">
                Infrastructure builds follow Razorbill&apos;s staged delivery
                workflow: proposal generation, custom scoping, initial deposit
                settlement, brand asset collection, S3/CloudFront tenant
                configuration, client staging sign-off, and production launch.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                3. Storage Quotas, Suspension &amp; Deletion
              </h2>
              <p className="mt-2">
                Each studio tenant is provisioned with agreed S3 storage and
                CloudFront egress quotas. Razorbill reserves the right to
                temporarily suspend tenant delivery endpoints in cases of
                unresolved billing default, abuse, or security compromise.
                Tenants scheduled for deletion enter a hold window prior to
                irreversible bucket and database record purge.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                4. Intellectual Property Sovereignty
              </h2>
              <p className="mt-2">
                Each studio retains 100% ownership of its photography assets,
                domain names, and custom brand identity. Razorbill retains
                ownership of the Central Gallery Platform Core, tenant-aware
                authorization runtime, and orchestration tooling.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

