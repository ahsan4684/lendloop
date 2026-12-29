import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { publicNeighborName, requireAdmin } from "./lib/auth";
import {
  EVENT_ID_HEADER,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  buildSigningPayload,
  signHmacSha256,
} from "./lib/crypto";
import { safeErrorMessage, todayIsoUtc } from "./lib/validation";

/**
 * INTERNAL ACTION: Signs and sends a minimized request/loan event payload to n8n.
 * Runs asynchronously via Convex scheduler so user mutations remain fast & reliable.
 */
export const dispatchRequestEvent = internalAction({
  args: {
    eventId: v.string(),
    loanId: v.id("loans"),
    eventType: v.string(),
    timestamp: v.number(),
    loanStatus: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    toolName: v.string(),
    toolCategory: v.string(),
    recipientRole: v.union(v.literal("lender"), v.literal("borrower")),
    recipientDisplayName: v.string(),
    recipientEmail: v.string(),
    actorDisplayName: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

    if (!webhookUrl || !webhookSecret) {
      await ctx.runMutation(internal.automations.recordEvent, {
        loanId: args.loanId,
        eventType: args.eventType,
        source: "convex",
        direction: "outbound",
        status: "failed",
        summary: "n8n webhook not configured (skipped delivery)",
        idempotencyKey: `dispatch_skip:${args.eventId}`,
        workflowName: "Request Notification",
        errorMessage: "Missing N8N_REQUEST_WEBHOOK_URL or N8N_WEBHOOK_SECRET",
      });
      return { delivered: false, reason: "not_configured" };
    }

    // Data-minimized outbound webhook body
    const payload = {
      eventId: args.eventId,
      idempotencyKey: `notif:${args.eventId}`,
      eventType: args.eventType,
      timestamp: args.timestamp,
      loan: {
        id: String(args.loanId),
        status: args.loanStatus,
        startDate: args.startDate,
        endDate: args.endDate,
      },
      tool: {
        name: args.toolName,
        category: args.toolCategory,
      },
      recipient: {
        role: args.recipientRole,
        displayName: args.recipientDisplayName,
        email: args.recipientEmail,
      },
      actor: {
        displayName: args.actorDisplayName,
      },
    };

    const rawBody = JSON.stringify(payload);
    const tsHeader = String(Date.now());
    const signature = await signHmacSha256(
      webhookSecret,
      buildSigningPayload(tsHeader, rawBody)
    );

    const maxAttempts = 3;
    let lastError = "Unknown delivery error";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            [TIMESTAMP_HEADER]: tsHeader,
            [SIGNATURE_HEADER]: signature,
            [EVENT_ID_HEADER]: args.eventId,
          },
          body: rawBody,
        });

        if (response.ok) {
          await ctx.runMutation(internal.automations.recordEvent, {
            loanId: args.loanId,
            eventType: args.eventType,
            source: "convex",
            direction: "outbound",
            status: "succeeded",
            summary: `Delivered ${args.eventType} to n8n`,
            idempotencyKey: `dispatch_ok:${args.eventId}`,
            workflowName: "Request Notification",
          });
          return { delivered: true, attempts: attempt };
        }

        lastError = `HTTP ${response.status}: ${response.statusText}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }

      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }

    await ctx.runMutation(internal.automations.recordEvent, {
      loanId: args.loanId,
      eventType: args.eventType,
      source: "convex",
      direction: "outbound",
      status: "failed",
      summary: `Failed to deliver ${args.eventType} to n8n after ${maxAttempts} attempts`,
      idempotencyKey: `dispatch_err:${args.eventId}`,
      workflowName: "Request Notification",
      errorMessage: safeErrorMessage(lastError),
    });

    return { delivered: false, reason: safeErrorMessage(lastError) };
  },
});

/**
 * INTERNAL MUTATION: Idempotently records an automation event.
 * Duplicate idempotency keys return `{ duplicate: true }` without creating a second row.
 */
export const recordEvent = internalMutation({
  args: {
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
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { duplicate: true, eventId: existing._id };
    }

    const eventId = await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: args.eventType,
      source: args.source,
      direction: args.direction,
      status: args.status,
      summary: args.summary.slice(0, 240),
      idempotencyKey: args.idempotencyKey,
      workflowName: args.workflowName,
      executionId: args.executionId,
      errorMessage: args.errorMessage
        ? safeErrorMessage(args.errorMessage)
        : undefined,
      createdAt: Date.now(),
    });

    return { duplicate: false, eventId };
  },
});

/**
 * INTERNAL QUERY: Returns overdue loans needing a reminder on `asOfDate`.
 * Only returns the minimum fields needed by the n8n Overdue Reminders workflow.
 */
export const getOverdueLoansInternal = internalQuery({
  args: {
    asOfDate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const asOf = args.asOfDate ?? todayIsoUtc();
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) => q.eq("status", "approved"))
      .collect();
    const markedOverdue = await ctx.db
      .query("loans")
      .withIndex("by_status_end_date", (q) => q.eq("status", "overdue"))
      .collect();

    const candidates = [...approved, ...markedOverdue].filter(
      (loan) => loan.endDate < asOf && loan.lastReminderDate !== asOf
    );

    const results = await Promise.all(
      candidates.map(async (loan) => {
        const tool = await ctx.db.get(loan.toolId);
        const borrower = await ctx.db.get(loan.borrowerId);
        const owner = await ctx.db.get(loan.ownerId);

        const daysOverdue = Math.max(
          1,
          Math.round(
            (Date.parse(`${asOf}T00:00:00.000Z`) -
              Date.parse(`${loan.endDate}T00:00:00.000Z`)) /
              (24 * 60 * 60 * 1000)
          )
        );

        return {
          loanId: String(loan._id),
          toolName: tool?.name ?? "Borrowed tool",
          dueDate: loan.endDate,
          daysOverdue,
          reminderDate: asOf,
          idempotencyKey: `overdue:${loan._id}:${asOf}`,
          borrower: {
            displayName: publicNeighborName(borrower),
            email: borrower?.email ?? "",
          },
          lenderDisplayName: publicNeighborName(owner),
          previousReminders: loan.reminderCount,
        };
      })
    );

    return { asOf, count: results.length, loans: results };
  },
});

/**
 * INTERNAL MUTATION: Idempotently acknowledges that n8n sent an overdue reminder.
 * Safe under retries: repeated calls with the same idempotencyKey will NOT
 * increment reminderCount or insert a duplicate automationEvent.
 */
export const ackOverdueReminderInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    reminderDate: v.string(),
    idempotencyKey: v.string(),
    summary: v.optional(v.string()),
    executionId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return {
        status: "already_processed" as const,
        duplicate: true,
        eventId: existing._id,
      };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("NOT_FOUND: Loan does not exist.");
    }

    const now = Date.now();
    // Mark approved loan as overdue and bump reminder tracking exactly once
    const nextStatus = loan.status === "approved" ? "overdue" : loan.status;
    if (loan.status === "approved" || loan.status === "overdue") {
      await ctx.db.patch(loan._id, {
        status: nextStatus,
        lastReminderDate: args.reminderDate,
        reminderCount: loan.reminderCount + 1,
        updatedAt: now,
      });
    }

    const eventId = await ctx.db.insert("automationEvents", {
      loanId: loan._id,
      eventType: "reminder.sent",
      source: "n8n",
      direction: "inbound",
      status: "succeeded",
      summary: (args.summary ?? "Overdue reminder sent to borrower").slice(0, 240),
      idempotencyKey: args.idempotencyKey,
      workflowName: "Overdue Reminders",
      executionId: args.executionId,
      createdAt: now,
    });

    return {
      status: "recorded" as const,
      duplicate: false,
      eventId,
      loanStatus: nextStatus,
    };
  },
});

/**
 * ADMIN ONLY: Returns recent failed or notable automation events for observability.
 */
export const listRecentForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const events = await ctx.db
      .query("automationEvents")
      .withIndex("by_created")
      .order("desc")
      .take(40);

    return events.map((e) => ({
      _id: e._id,
      loanId: e.loanId,
      eventType: e.eventType,
      source: e.source,
      direction: e.direction,
      status: e.status,
      summary: e.summary,
      workflowName: e.workflowName,
      executionId: e.executionId,
      errorMessage: e.errorMessage,
      createdAt: e.createdAt,
    }));
  },
});
