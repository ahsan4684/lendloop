import Link from "next/link";
import { Repeat2 } from "lucide-react";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 text-stone-900 transition-opacity hover:opacity-85"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm">
        <Repeat2 className="h-4.5 w-4.5" strokeWidth={2.2} />
      </span>
      <span className="text-lg font-semibold tracking-tight">LendLoop</span>
    </Link>
  );
}
