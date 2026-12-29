import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionLoanStatus,
  dateRangesOverlap,
  isValidIsoDate,
  safeErrorMessage,
  validateDateRange,
} from "../convex/lib/validation.ts";

test("isValidIsoDate validates real calendar dates", () => {
  assert.equal(isValidIsoDate("2026-12-28"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("28-12-2026"), false);
});

test("validateDateRange enforces ordering, past dates, and max duration", () => {
  const nowMs = Date.parse("2026-12-28T12:00:00.000Z");

  assert.deepEqual(
    validateDateRange("2026-12-28", "2027-01-02", { nowMs }),
    { ok: true }
  );
  assert.equal(
    validateDateRange("2026-12-27", "2026-12-30", { nowMs }).ok,
    false
  );
  assert.equal(
    validateDateRange("2027-01-05", "2027-01-02", { nowMs }).ok,
    false
  );
  assert.equal(
    validateDateRange("2026-12-28", "2027-06-01", { nowMs }).ok,
    false
  );
});

test("dateRangesOverlap accurately detects inclusive overlap", () => {
  assert.equal(
    dateRangesOverlap("2026-12-01", "2026-12-05", "2026-12-05", "2026-12-08"),
    true
  );
  assert.equal(
    dateRangesOverlap("2026-12-01", "2026-12-05", "2026-12-06", "2026-12-08"),
    false
  );
});

test("canTransitionLoanStatus enforces strict state machine rules", () => {
  assert.equal(canTransitionLoanStatus("pending", "approved"), true);
  assert.equal(canTransitionLoanStatus("pending", "declined"), true);
  assert.equal(canTransitionLoanStatus("pending", "cancelled"), true);
  assert.equal(canTransitionLoanStatus("pending", "returned"), false);

  assert.equal(canTransitionLoanStatus("approved", "returned"), true);
  assert.equal(canTransitionLoanStatus("approved", "overdue"), true);
  assert.equal(canTransitionLoanStatus("approved", "cancelled"), false);

  assert.equal(canTransitionLoanStatus("overdue", "returned"), true);
  assert.equal(canTransitionLoanStatus("returned", "approved"), false);
  assert.equal(canTransitionLoanStatus("declined", "approved"), false);
});

test("safeErrorMessage redacts tokens, secrets, and signatures", () => {
  const raw =
    "Request failed Authorization: Bearer super_secret_token_123 sig=sha256=deadbeef1234 secret=myval";
  const cleaned = safeErrorMessage(raw);
  assert.equal(cleaned.includes("super_secret_token_123"), false);
  assert.equal(cleaned.includes("deadbeef1234"), false);
  assert.equal(cleaned.includes("myval"), false);
  assert.equal(cleaned.includes("[REDACTED]"), true);
});
