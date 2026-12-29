"use client";

import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { CATEGORY_LABEL_MAP, type ToolCategory } from "@/lib/domain";
import { Lock, Wrench } from "lucide-react";

const hasConvexAndClerk = Boolean(
  process.env.NEXT_PUBLIC_CONVEX_URL &&
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);

function LivePublicToolList() {
  const tools = useQuery(api.tools.listPublic);

  if (tools === undefined) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-20 animate-pulse rounded-2xl border border-stone-200/70 bg-white p-5"
          />
        ))}
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
        <Wrench className="mx-auto mb-3 h-7 w-7 text-stone-400" />
        <p className="text-sm font-medium text-stone-700">
          No tools are currently listed as available.
        </p>
        <p className="mt-1 text-xs text-stone-500">
          Sign in to share your first tool with the neighborhood.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <div
          key={tool._id}
          className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
        >
          <span className="truncate font-medium text-stone-900">
            {tool.name}
          </span>
          <span className="shrink-0 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-600">
            {CATEGORY_LABEL_MAP[tool.category as ToolCategory] ?? tool.category}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PublicToolList() {
  if (!hasConvexAndClerk) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white/80 px-6 py-10 text-center">
        <Lock className="mx-auto mb-2.5 h-6 w-6 text-stone-400" />
        <p className="text-sm font-medium text-stone-700">
          Connect Convex to load live available tools
        </p>
        <p className="mt-1 text-xs text-stone-500">
          Public listings display tool name and category only — never owner
          details.
        </p>
      </div>
    );
  }

  return <LivePublicToolList />;
}
