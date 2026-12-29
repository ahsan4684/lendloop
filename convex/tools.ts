import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { toolCategoryValidator, toolConditionValidator } from "./schema";
import { publicNeighborName, requireUser } from "./lib/auth";
import { isLoanActive, sanitizeText } from "./lib/validation";

/**
 * PUBLIC QUERY (unauthenticated):
 * Strictly minimized per privacy requirements — returns ONLY tool name and category
 * for available, non-deleted listings. Zero owner details, descriptions, or conditions.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const allTools = await ctx.db.query("tools").collect();
    const loans = await ctx.db.query("loans").collect();

    const currentlyBorrowedToolIds = new Set(
      loans.filter((l) => isLoanActive(l.status)).map((l) => String(l.toolId))
    );

    return allTools
      .filter(
        (t) =>
          !t.isDeleted &&
          t.isAvailable &&
          !currentlyBorrowedToolIds.has(String(t._id))
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
      }));
  },
});

/**
 * AUTHENTICATED QUERY:
 * Returns all non-deleted tools with availability status, filterable by category.
 * Exposes only a short neighbor display name and Trusted Lender badge (never emails).
 */
export const listAll = query({
  args: {
    category: v.optional(toolCategoryValidator),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireUser(ctx);

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .collect()
      : await ctx.db.query("tools").collect();

    const activeTools = tools
      .filter((t) => !t.isDeleted)
      .sort((a, b) => b.createdAt - a.createdAt);

    const loans = await ctx.db.query("loans").collect();
    const activeLoanByTool = new Map<string, { endDate: string; status: string }>();
    for (const loan of loans) {
      if (isLoanActive(loan.status)) {
        activeLoanByTool.set(String(loan.toolId), {
          endDate: loan.endDate,
          status: loan.status,
        });
      }
    }

    const ownerIds = Array.from(new Set(activeTools.map((t) => t.ownerId)));
    const owners = await Promise.all(ownerIds.map((id) => ctx.db.get(id)));
    const ownerMap = new Map(
      owners.filter((u): u is NonNullable<typeof u> => u !== null).map((u) => [String(u._id), u])
    );

    return activeTools.map((tool) => {
      const owner = ownerMap.get(String(tool.ownerId)) ?? null;
      const activeLoan = activeLoanByTool.get(String(tool._id));
      const availabilityStatus: "available" | "borrowed" | "paused" = !tool.isAvailable
        ? "paused"
        : activeLoan
          ? "borrowed"
          : "available";

      return {
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable: tool.isAvailable,
        availabilityStatus,
        activeLoanEndDate: activeLoan?.endDate ?? null,
        ownerDisplayName: publicNeighborName(owner),
        ownerIsTrustedLender: owner?.isTrustedLender ?? false,
        isOwner: String(tool.ownerId) === String(currentUser._id),
        canDelete:
          String(tool.ownerId) === String(currentUser._id) ||
          currentUser.role === "admin",
        createdAt: tool.createdAt,
      };
    });
  },
});

/**
 * AUTHENTICATED QUERY: Lists only tools owned by the current user.
 */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);

    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    const active = tools
      .filter((t) => !t.isDeleted)
      .sort((a, b) => b.createdAt - a.createdAt);

    const loans = await ctx.db.query("loans").collect();

    return active.map((tool) => {
      const toolLoans = loans.filter((l) => String(l.toolId) === String(tool._id));
      const hasActiveLoan = toolLoans.some((l) => isLoanActive(l.status));
      const pendingCount = toolLoans.filter((l) => l.status === "pending").length;

      return {
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        isAvailable: tool.isAvailable,
        availabilityStatus: !tool.isAvailable
          ? ("paused" as const)
          : hasActiveLoan
            ? ("borrowed" as const)
            : ("available" as const),
        pendingCount,
        createdAt: tool.createdAt,
        updatedAt: tool.updatedAt,
      };
    });
  },
});

/**
 * AUTHENTICATED MUTATION: Create a new tool listing owned by the caller.
 */
export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = sanitizeText(args.name, "Tool name", 2, 80);
    const description = sanitizeText(args.description, "Description", 5, 400);
    const now = Date.now();

    const toolId = await ctx.db.insert("tools", {
      name,
      category: args.category,
      condition: args.condition,
      description,
      ownerId: user._id,
      isAvailable: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });

    return { _id: toolId };
  },
});

/**
 * AUTHENTICATED MUTATION: Edit only the caller's own listing.
 * (Admins remove listings via `remove`; edits remain owner-scoped.)
 */
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(toolCategoryValidator),
    condition: v.optional(toolConditionValidator),
    description: v.optional(v.string()),
    isAvailable: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);

    if (!tool || tool.isDeleted) {
      throw new Error("NOT_FOUND: Tool listing not found.");
    }

    if (String(tool.ownerId) !== String(user._id)) {
      throw new Error("FORBIDDEN: You can only edit your own listings.");
    }

    const patch: {
      name?: string;
      category?: typeof tool.category;
      condition?: typeof tool.condition;
      description?: string;
      isAvailable?: boolean;
      updatedAt: number;
    } = { updatedAt: Date.now() };

    if (args.name !== undefined) {
      patch.name = sanitizeText(args.name, "Tool name", 2, 80);
    }
    if (args.category !== undefined) patch.category = args.category;
    if (args.condition !== undefined) patch.condition = args.condition;
    if (args.description !== undefined) {
      patch.description = sanitizeText(args.description, "Description", 5, 400);
    }
    if (args.isAvailable !== undefined) patch.isAvailable = args.isAvailable;

    await ctx.db.patch(args.toolId, patch);
    return { ok: true };
  },
});

/**
 * AUTHENTICATED MUTATION: Soft-deletes a listing.
 * RBAC: Allowed for the listing owner OR an admin.
 */
export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);

    if (!tool || tool.isDeleted) {
      throw new Error("NOT_FOUND: Tool listing not found.");
    }

    const isOwner = String(tool.ownerId) === String(user._id);
    const isAdmin = user.role === "admin";
    if (!isOwner && !isAdmin) {
      throw new Error(
        "FORBIDDEN: Only the owner or an admin can remove this listing."
      );
    }

    await ctx.db.patch(args.toolId, {
      isDeleted: true,
      isAvailable: false,
      deletedBy: user._id,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return { ok: true, removedByAdmin: !isOwner && isAdmin };
  },
});
