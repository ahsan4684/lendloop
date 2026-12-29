import { BrandMark } from "@/components/brand-mark";
import {
  PublicHeaderActions,
  PublicHeroCta,
} from "@/components/public-auth-actions";
import { PublicToolList } from "@/components/public-tool-list";
import { BellRing, ShieldCheck, Users } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf9f6]">
      <header className="border-b border-stone-200/70 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandMark href="/" />
          <PublicHeaderActions />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        <section className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <Users className="h-3.5 w-3.5" />
            Neighborhood tool-lending board
          </div>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl">
            Borrow what you need.
            <br />
            <span className="text-emerald-800">Lend what you don&apos;t.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-stone-600 sm:text-lg">
            A calm, trusted way for neighbors to share drills, ladders, camping
            gear, and kitchen appliances — with automatic booking updates and
            gentle return reminders.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <PublicHeroCta />
            <span className="text-xs text-stone-500">
              Free for verified neighbors · Privacy-first listings
            </span>
          </div>
        </section>

        <section className="mt-16">
          <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">
                Available right now
              </h2>
              <p className="mt-0.5 text-sm text-stone-500">
                Read-only preview showing tool name and category only. Sign in
                to view details or request a borrow date.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-stone-200 bg-white px-3 py-1 text-xs text-stone-600 sm:self-auto">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              No owner details exposed
            </span>
          </div>
          <PublicToolList />
        </section>

        <section className="mt-16 grid gap-4 border-t border-stone-200/80 pt-10 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-200/70 bg-white p-5">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            <h3 className="mt-3 text-sm font-semibold text-stone-900">
              Privacy by default
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Public visitors see only available tool names and categories. Full
              details stay behind authenticated, role-checked queries.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/70 bg-white p-5">
            <Users className="h-5 w-5 text-emerald-700" />
            <h3 className="mt-3 text-sm font-semibold text-stone-900">
              Trusted neighbors
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Admins can recognize reliable lenders with a Trusted Lender badge
              and step in to moderate listings when needed.
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/70 bg-white p-5">
            <BellRing className="h-5 w-5 text-emerald-700" />
            <h3 className="mt-3 text-sm font-semibold text-stone-900">
              Automated reminders
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Signed n8n workflows notify neighbors on status changes and send
              idempotent daily reminders for overdue returns.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200/70 py-8 text-center text-xs text-stone-400">
        LendLoop · Neighborhood Tool Lending · Built with Next.js, Clerk,
        Convex &amp; n8n
      </footer>
    </div>
  );
}
