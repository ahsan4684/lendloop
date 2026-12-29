import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

/**
 * Looks up the authenticated Convex user record from the verified Clerk JWT.
 * Returns null if unauthenticated or if the user hasn't been synced yet.
 */
export async function getCurrentUserOrNull(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  return await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

/**
 * Requires an authenticated, synced LendLoop user.
 * Throws a consistent error when unauthenticated.
 */
export async function requireUser(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const user = await getCurrentUserOrNull(ctx);
  if (!user) {
    throw new Error("UNAUTHORIZED: Please sign in to continue.");
  }
  return user;
}

/**
 * Requires an authenticated user whose server-side role is "admin".
 * Never trusts roles sent from the client.
 */
export async function requireAdmin(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new Error("FORBIDDEN: Admin privileges are required.");
  }
  return user;
}

/**
 * Returns a short, privacy-preserving display name (never exposes email).
 */
export function publicNeighborName(user: Doc<"users"> | null): string {
  if (!user) return "Neighbor";
  const parts = user.displayName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || "Neighbor";
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}
