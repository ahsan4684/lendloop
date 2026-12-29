/**
 * Pure Web Crypto HMAC-SHA256 signing & verification utilities.
 * Runs identically in the Convex default V8 runtime and Node.js 20+.
 */

export const SIGNATURE_HEADER = "X-LendLoop-Signature";
export const TIMESTAMP_HEADER = "X-LendLoop-Timestamp";
export const EVENT_ID_HEADER = "X-LendLoop-Event-Id";
export const DEFAULT_ALLOWED_CLOCK_SKEW_MS = 5 * 60 * 1000; // 5 minutes

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Constant-time string comparison to prevent timing side-channel attacks.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    mismatch |= codeA ^ codeB;
  }
  return mismatch === 0;
}

/**
 * Canonical signing payload: "<timestamp>.<message>"
 * For POST webhooks, <message> is the raw request body.
 * For GET requests, <message> is "<METHOD>.<pathWithQuery>".
 */
export function buildSigningPayload(timestamp: string, message: string): string {
  return `${timestamp}.${message}`;
}

/**
 * Computes "sha256=<hex>" HMAC signature using Web Crypto API.
 */
export async function signHmacSha256(
  secret: string,
  payload: string
): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error("Webhook secret must be configured and at least 16 characters.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );

  return `sha256=${bytesToHex(new Uint8Array(signatureBuffer))}`;
}

export interface VerifyResult {
  valid: boolean;
  reason?:
    | "missing_headers"
    | "invalid_timestamp"
    | "timestamp_out_of_window"
    | "invalid_signature"
    | "missing_secret";
}

/**
 * Verifies an HMAC-SHA256 webhook signature and enforces a replay-protection window.
 */
export async function verifyHmacSignature(params: {
  secret: string | undefined;
  timestampHeader: string | null;
  signatureHeader: string | null;
  message: string;
  nowMs?: number;
  allowedSkewMs?: number;
}): Promise<VerifyResult> {
  const {
    secret,
    timestampHeader,
    signatureHeader,
    message,
    nowMs = Date.now(),
    allowedSkewMs = DEFAULT_ALLOWED_CLOCK_SKEW_MS,
  } = params;

  if (!secret || secret.length < 16) {
    return { valid: false, reason: "missing_secret" };
  }

  if (!timestampHeader || !signatureHeader) {
    return { valid: false, reason: "missing_headers" };
  }

  if (!/^\d{10,16}$/.test(timestampHeader.trim())) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  const timestampMs = Number(timestampHeader.trim());
  if (!Number.isFinite(timestampMs)) {
    return { valid: false, reason: "invalid_timestamp" };
  }

  if (Math.abs(nowMs - timestampMs) > allowedSkewMs) {
    return { valid: false, reason: "timestamp_out_of_window" };
  }

  const payload = buildSigningPayload(timestampHeader.trim(), message);
  const expected = await signHmacSha256(secret, payload);
  const received = signatureHeader.trim().toLowerCase();

  if (!constantTimeEqual(expected, received)) {
    return { valid: false, reason: "invalid_signature" };
  }

  return { valid: true };
}
