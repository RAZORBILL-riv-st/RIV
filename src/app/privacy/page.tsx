import { PublicShell } from "@/components/PublicShell";

export default function PrivacyPage() {
  return (
    <PublicShell>
      <section className="border-b border-hairline bg-white py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-slate">
            Effective November 2026
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-obsidian">
            Privacy Policy
          </h1>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-ash">
            <div>
              <h2 className="text-base font-semibold text-obsidian">
                1. Scope &amp; Razorbill Data Roles
              </h2>
              <p className="mt-2">
                Razorbill Infrastructure Systems (&ldquo;Razorbill&rdquo;)
                collects operational consultation and contact details directly
                submitted by photography studio representatives through this
                website. For studio media hosted on Razorbill&apos;s Central
                Gallery Platform Core, each provisioned studio tenant acts as the
                data controller for its client galleries while Razorbill acts as
                infrastructure processor.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                2. Consultation &amp; CRM Information
              </h2>
              <p className="mt-2">
                Information submitted via Book a Consultation or Contact Us—such
                as studio name, website URL, estimated storage volume, expected
                traffic, and work email—is stored in Razorbill&apos;s internal
                PostgreSQL operations database solely to prepare custom
                technical scoping proposals and communicate with your studio.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                3. Private S3 Storage &amp; Signed CloudFront Delivery
              </h2>
              <p className="mt-2">
                Studio photography assets reside in private AWS S3 buckets
                enforcing Origin Access Control. Signed URLs and Signed Cookies
                issued by Razorbill&apos;s authorization layer contain
                time-bounded cryptographic expiration policies and are never
                indexed publicly.
              </p>
            </div>

            <div>
              <h2 className="text-base font-semibold text-obsidian">
                4. Tenant Isolation &amp; Audit Retention
              </h2>
              <p className="mt-2">
                All platform operations, permission updates, backup triggers,
                and access denials are logged per tenant identifier inside
                Razorbill&apos;s audit ledger to verify logical separation and
                prevent unauthorized cross-tenant access.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}

