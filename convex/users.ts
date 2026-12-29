import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { userRoleValidator } from "./schema";
import { getCurrentUserOrNull, requireAdmin } from "./lib/auth";
import { sanitizeText } from "./lib/validation";

/**
 * Syncs the authenticated Clerk user into Convex.
 * SECURITY: Always defaults new users to role="user" and NEVER allows
 * clients to pass or escalate their own role or trusted-lender status.
 */
export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("UNAUTHORIZED: Must be signed in to sync profile.");
    }

    const email = (identity.email ?? "").trim().toLowerCase();
    const rawName =
      identity.name ??
      identity.nickname ??
      (email ? email.split("@")[0] : "Neighbor");
    const displayName = sanitizeText(rawName, "Display name", 1, 80);
    const now = Date.now();

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existing) {
      const patch: {
        email?: string;
        displayName?: string;
        updatedAt: number;
      } = { updatedAt: now };

      if (email && email !== existing.email) patch.email = email;
      if (displayName !== existing.displayName) patch.displayName = displayName;

      await ctx.db.patch(existing._id, patch);
      return {
        _id: existing._id,
        displayName: patch.displayName ?? existing.displayName,
        role: existing.role,
        isTrustedLender: existing.isTrustedLender,
      };
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      displayName,
      role: "user", // Strict least-privilege default
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });

    return {
      _id: userId,
      displayName,
      role: "user" as const,
      isTrustedLender: false,
    };
  },
});

/**
 * Returns the currently signed-in user's own profile (without internal clerkId).
 */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;

    return {
      _id: user._id,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
      createdAt: user.createdAt,
    };
  },
});

/**
 * ADMIN ONLY: Lists all registered members so admins can manage Trusted Lender badges.
 */
export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").collect();

    const listingCountByOwner = new Map<string, number>();
    for (const tool of tools) {
      if (!tool.isDeleted) {
        const key = String(tool.ownerId);
        listingCountByOwner.set(key, (listingCountByOwner.get(key) ?? 0) + 1);
      }
    }

    return users
      .map((u) => ({
        _id: u._id,
        displayName: u.displayName,
        email: u.email,
        role: u.role,
        isTrustedLender: u.isTrustedLender,
        listingCount: listingCountByOwner.get(String(u._id)) ?? 0,
        createdAt: u.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * ADMIN ONLY: Marks or unmarks a lender as a "Trusted Lender".
 */
export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new Error("NOT_FOUND: User does not exist.");
    }

    await ctx.db.patch(args.userId, {
      isTrustedLender: args.isTrustedLender,
      updatedAt: Date.now(),
    });

    return { ok: true, userId: args.userId, isTrustedLender: args.isTrustedLender };
  },
});

/**
 * INTERNAL ONLY: Safe operator bootstrap to promote/demote a user's role.
 * Invoke via CLI: `npx convex run users:setRoleByEmail '{"email":"you@example.com","role":"admin"}'`
 * Never callable from the browser/client.
 */
export const setRoleByEmail = internalMutation({
  args: {
    email: v.string(),
    role: userRoleValidator,
  },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .unique();

    if (!user) {
      throw new Error(`No user found with email ${normalized}`);
    }

    await ctx.db.patch(user._id, {
      role: args.role,
      updatedAt: Date.now(),
    });

    return { userId: user._id, email: normalized, role: args.role };
  },
});
