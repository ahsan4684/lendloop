import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { BoardWorkspace } from "@/components/board-workspace";

export const dynamic = "force-dynamic";

export default function BoardPage() {
  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
      process.env.NEXT_PUBLIC_CONVEX_URL
  );

  if (!isConfigured) {
    return (
      <div className="min-h-screen bg-[#faf9f6]">
        <header className="border-b border-stone-200/80 bg-white/80">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <BrandMark href="/" />
          </div>
        </header>
        <main className="mx-auto max-w-lg px-4 py-20 text-center">
          <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
            <h1 className="text-lg font-semibold text-stone-900">
              Complete local setup to open the board
            </h1>
            <p className="mt-2 text-sm text-stone-600">
              Copy <code>.env.example</code> to <code>.env.local</code>, add
              your Clerk keys, and run <code>npx convex dev</code> to connect
              your backend.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-xl bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900"
            >
              Back to public preview
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return <BoardWorkspace />;
}
