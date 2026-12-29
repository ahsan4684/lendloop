import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  DEFAULT_ALLOWED_CLOCK_SKEW_MS,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifyHmacSignature,
} from "./lib/crypto";
import { isValidIsoDate, safeErrorMessage } from "./lib/validation";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function getAllowedSkewMs(): number {
  const raw = process.env.N8N_ALLOWED_CLOCK_SKEW_MS;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : DEFAULT_ALLOWED_CLOCK_SKEW_MS;
}

/**
 * Health check endpoint (non-sensitive).
 */
http.route({
  path: "/api/health",
  method: "GET",
  handler: httpAction(async () => {
    return jsonResponse({ ok: true, service: "lendloop-convex" });
  }),
});

/**
 * GET /api/internal/overdue-loans?asOf=YYYY-MM-DD
 * Signed message format: "<timestamp>.GET.<pathWithQuery>"
 */
http.route({
  path: "/api/internal/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const pathWithQuery = `${url.pathname}${url.search}`;

    const verification = await verifyHmacSignature({
      secret: process.env.N8N_WEBHOOK_SECRET,
      timestampHeader: request.headers.get(TIMESTAMP_HEADER),
      signatureHeader: request.headers.get(SIGNATURE_HEADER),
      message: `GET.${pathWithQuery}`,
      allowedSkewMs: getAllowedSkewMs(),
    });

    if (!verification.valid) {
      return jsonResponse(
        { error: "Invalid request signature", reason: verification.reason },
        401
      );
    }

    const asOfParam = url.searchParams.get("asOf") ?? undefined;
    if (asOfParam && !isValidIsoDate(asOfParam)) {
      return jsonResponse({ error: "Invalid asOf date (expected YYYY-MM-DD)" }, 400);
    }

    const data = await ctx.runQuery(
      internal.automations.getOverdueLoansInternal,
      { asOfDate: asOfParam }
    );

    return jsonResponse(data, 200);
  }),
});

/**
 * POST /api/internal/overdue-reminders/ack
 * Signed message format: "<timestamp>.<rawBody>"
 * Idempotent by `idempotencyKey`.
 */
http.route({
  path: "/api/internal/overdue-reminders/ack",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();

    const verification = await verifyHmacSignature({
      secret: process.env.N8N_WEBHOOK_SECRET,
      timestampHeader: request.headers.get(TIMESTAMP_HEADER),
      signatureHeader: request.headers.get(SIGNATURE_HEADER),
      message: rawBody,
      allowedSkewMs: getAllowedSkewMs(),
    });

    if (!verification.valid) {
      return jsonResponse(
        { error: "Invalid request signature", reason: verification.reason },
        401
      );
    }

    let body: {
      loanId?: string;
      reminderDate?: string;
      idempotencyKey?: string;
      summary?: string;
      executionId?: string;
    };

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    if (
      !body.loanId ||
      !body.reminderDate ||
      !body.idempotencyKey ||
      !isValidIsoDate(body.reminderDate)
    ) {
      return jsonResponse(
        {
          error:
            "Missing or invalid required fields: loanId, reminderDate (YYYY-MM-DD), idempotencyKey",
        },
        400
      );
    }

    try {
      const result = await ctx.runMutation(
        internal.automations.ackOverdueReminderInternal,
        {
          loanId: body.loanId as Id<"loans">,
          reminderDate: body.reminderDate,
          idempotencyKey: body.idempotencyKey,
          summary: body.summary,
          executionId: body.executionId,
        }
      );

      return jsonResponse(result, 200);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.startsWith("NOT_FOUND") ? 404 : 500;
      return jsonResponse({ error: safeErrorMessage(message) }, status);
    }
  }),
});

/**
 * POST /api/webhooks/automation-event
 * Receives write-backs from n8n Request Notification workflow so loans display
 * human-readable activity (e.g., "Approval notification sent 2 min ago").
 * Idempotent by `idempotencyKey`.
 */
http.route({
  path: "/api/webhooks/automation-event",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();

    const verification = await verifyHmacSignature({
      secret: process.env.N8N_WEBHOOK_SECRET,
      timestampHeader: request.headers.get(TIMESTAMP_HEADER),
      signatureHeader: request.headers.get(SIGNATURE_HEADER),
      message: rawBody,
      allowedSkewMs: getAllowedSkewMs(),
    });

    if (!verification.valid) {
      return jsonResponse(
        { error: "Invalid request signature", reason: verification.reason },
        401
      );
    }

    let body: {
      loanId?: string;
      eventType?: string;
      status?: "succeeded" | "failed";
      summary?: string;
      idempotencyKey?: string;
      workflowName?: string;
      executionId?: string;
      errorMessage?: string;
    };

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    if (!body.eventType || !body.summary || !body.idempotencyKey) {
      return jsonResponse(
        { error: "Missing required fields: eventType, summary, idempotencyKey" },
        400
      );
    }

    const result = await ctx.runMutation(internal.automations.recordEvent, {
      loanId: body.loanId ? (body.loanId as Id<"loans">) : undefined,
      eventType: body.eventType.slice(0, 80),
      source: "n8n",
      direction: "inbound",
      status: body.status === "failed" ? "failed" : "succeeded",
      summary: body.summary,
      idempotencyKey: body.idempotencyKey,
      workflowName: body.workflowName,
      executionId: body.executionId,
      errorMessage: body.errorMessage,
    });

    return jsonResponse(result, 200);
  }),
});

/**
 * POST /api/internal/automation-errors
 * Receives sanitized workflow failure reports from the n8n Error Handler workflow.
 */
http.route({
  path: "/api/internal/automation-errors",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();

    const verification = await verifyHmacSignature({
      secret: process.env.N8N_WEBHOOK_SECRET,
      timestampHeader: request.headers.get(TIMESTAMP_HEADER),
      signatureHeader: request.headers.get(SIGNATURE_HEADER),
      message: rawBody,
      allowedSkewMs: getAllowedSkewMs(),
    });

    if (!verification.valid) {
      return jsonResponse(
        { error: "Invalid request signature", reason: verification.reason },
        401
      );
    }

    let body: {
      workflowName?: string;
      executionId?: string;
      failedNode?: string;
      errorMessage?: string;
      idempotencyKey?: string;
    };

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload" }, 400);
    }

    const workflowName = (body.workflowName ?? "Unknown workflow").slice(0, 80);
    const failedNode = (body.failedNode ?? "unknown node").slice(0, 80);
    const executionId = body.executionId?.slice(0, 80);
    const idempotencyKey =
      body.idempotencyKey ?? `error:${workflowName}:${executionId ?? Date.now()}`;

    const result = await ctx.runMutation(internal.automations.recordEvent, {
      eventType: "workflow.error",
      source: "n8n",
      direction: "inbound",
      status: "failed",
      summary: `Workflow "${workflowName}" failed at node "${failedNode}"`,
      idempotencyKey,
      workflowName,
      executionId,
      errorMessage: safeErrorMessage(body.errorMessage ?? "Unknown workflow error"),
    });

    return jsonResponse(result, 200);
  }),
});

export default http;
