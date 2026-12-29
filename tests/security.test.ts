import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSigningPayload,
  constantTimeEqual,
  signHmacSha256,
  verifyHmacSignature,
} from "../convex/lib/crypto.ts";

const TEST_SECRET = "test-webhook-secret-minimum-32-chars-ok";

test("signHmacSha256 and verifyHmacSignature accept valid fresh request", async () => {
  const nowMs = 1_750_000_000_000;
  const ts = String(nowMs);
  const rawBody = JSON.stringify({ eventId: "evt_1", status: "approved" });
  const signature = await signHmacSha256(
    TEST_SECRET,
    buildSigningPayload(ts, rawBody)
  );

  const result = await verifyHmacSignature({
    secret: TEST_SECRET,
    timestampHeader: ts,
    signatureHeader: signature,
    message: rawBody,
    nowMs: nowMs + 10_000,
  });

  assert.deepEqual(result, { valid: true });
});

test("verifyHmacSignature rejects tampered payload", async () => {
  const nowMs = 1_750_000_000_000;
  const ts = String(nowMs);
  const original = JSON.stringify({ amount: 1 });
  const tampered = JSON.stringify({ amount: 999 });
  const signature = await signHmacSha256(
    TEST_SECRET,
    buildSigningPayload(ts, original)
  );

  const result = await verifyHmacSignature({
    secret: TEST_SECRET,
    timestampHeader: ts,
    signatureHeader: signature,
    message: tampered,
    nowMs,
  });

  assert.deepEqual(result, { valid: false, reason: "invalid_signature" });
});

test("verifyHmacSignature rejects stale timestamp (replay protection)", async () => {
  const nowMs = 1_750_000_000_000;
  const staleTs = String(nowMs - 10 * 60 * 1000);
  const body = "{}";
  const signature = await signHmacSha256(
    TEST_SECRET,
    buildSigningPayload(staleTs, body)
  );

  const result = await verifyHmacSignature({
    secret: TEST_SECRET,
    timestampHeader: staleTs,
    signatureHeader: signature,
    message: body,
    nowMs,
  });

  assert.deepEqual(result, { valid: false, reason: "timestamp_out_of_window" });
});

test("verifyHmacSignature rejects missing headers or weak secret", async () => {
  const missingHeaders = await verifyHmacSignature({
    secret: TEST_SECRET,
    timestampHeader: null,
    signatureHeader: null,
    message: "{}",
  });
  assert.deepEqual(missingHeaders, { valid: false, reason: "missing_headers" });

  const weakSecret = await verifyHmacSignature({
    secret: "short",
    timestampHeader: String(Date.now()),
    signatureHeader: "sha256=abc",
    message: "{}",
  });
  assert.deepEqual(weakSecret, { valid: false, reason: "missing_secret" });
});

test("constantTimeEqual handles equal, unequal, and differing-length strings", () => {
  assert.equal(constantTimeEqual("sha256=abcdef", "sha256=abcdef"), true);
  assert.equal(constantTimeEqual("sha256=abcdef", "sha256=abcdee"), false);
  assert.equal(constantTimeEqual("short", "longer"), false);
});
