import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const toolCategoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("automotive"),
  v.literal("diy_craft"),
  v.literal("other")
);

export const toolConditionValidator = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("worn")
);

export const userRoleValidator = v.union(
  v.literal("user"),
  v.literal("admin")
);

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
  v.literal("overdue")
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    displayName: v.string(),
    role: userRoleValidator,
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_email", ["email"])
    .index("by_role", ["role"]),

  tools: defineTable({
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
    ownerId: v.id("users"),
    isAvailable: v.boolean(),
    isDeleted: v.boolean(),
    deletedBy: v.optional(v.id("users")),
    deletedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_public_available", ["isDeleted", "isAvailable", "category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // ISO YYYY-MM-DD
    endDate: v.string(),   // ISO YYYY-MM-DD
    status: loanStatusValidator,
    note: v.optional(v.string()),
    decisionNote: v.optional(v.string()),
    lastReminderDate: v.optional(v.string()), // ISO YYYY-MM-DD
    reminderCount: v.number(),
    returnedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool", ["toolId"])
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_borrower_status", ["borrowerId", "status"])
    .index("by_status_end_date", ["status", "endDate"]),

  automationEvents: defineTable({
    loanId: v.optional(v.id("loans")),
    eventType: v.string(),
    source: v.union(v.literal("convex"), v.literal("n8n")),
    direction: v.union(
      v.literal("outbound"),
      v.literal("inbound"),
      v.literal("internal")
    ),
    status: v.union(
      v.literal("queued"),
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("duplicate_ignored")
    ),
    summary: v.string(),
    idempotencyKey: v.string(),
    workflowName: v.optional(v.string()),
    executionId: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_loan_created", ["loanId", "createdAt"])
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_created", ["createdAt"]),
});
