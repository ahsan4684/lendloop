export type LoanStatus =
  | "pending"
  | "approved"
  | "declined"
  | "cancelled"
  | "returned"
  | "overdue";

export type UserRole = "user" | "admin";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that a string is a real calendar date in YYYY-MM-DD format.
 */
export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === dateStr;
}

/**
 * Returns today's date in UTC as YYYY-MM-DD.
 */
export function todayIsoUtc(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Validates a requested borrow date range.
 */
export function validateDateRange(
  startDate: string,
  endDate: string,
  options?: { allowPastStart?: boolean; nowMs?: number }
): { ok: true } | { ok: false; error: string } {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return { ok: false, error: "Dates must use valid YYYY-MM-DD format." };
  }

  if (endDate < startDate) {
    return { ok: false, error: "End date must be on or after the start date." };
  }

  if (!options?.allowPastStart) {
    const today = todayIsoUtc(options?.nowMs);
    if (startDate < today) {
      return { ok: false, error: "Start date cannot be in the past." };
    }
  }

  // Guard against unreasonably long bookings (max 90 days)
  const startMs = Date.parse(`${startDate}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDate}T00:00:00.000Z`);
  const diffDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
  if (diffDays > 90) {
    return { ok: false, error: "Loans cannot exceed 90 days." };
  }

  return { ok: true };
}

/**
 * Inclusive date-range overlap check for YYYY-MM-DD strings.
 */
export function dateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/**
 * Strict state-machine rules for loan transitions.
 */
const ALLOWED_TRANSITIONS: Record<LoanStatus, ReadonlyArray<LoanStatus>> = {
  pending: ["approved", "declined", "cancelled"],
  approved: ["returned", "overdue"],
  overdue: ["returned"],
  declined: [],
  cancelled: [],
  returned: [],
};

export function canTransitionLoanStatus(
  from: LoanStatus,
  to: LoanStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Normalizes and validates user-supplied text fields.
 */
export function sanitizeText(
  input: string,
  fieldLabel: string,
  minLen: number,
  maxLen: number
): string {
  const trimmed = input.trim();
  if (trimmed.length < minLen) {
    throw new Error(`${fieldLabel} must be at least ${minLen} characters.`);
  }
  if (trimmed.length > maxLen) {
    throw new Error(`${fieldLabel} must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

export function sanitizeOptionalText(
  input: string | undefined,
  fieldLabel: string,
  maxLen: number
): string | undefined {
  if (input === undefined) return undefined;
  const trimmed = input.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length > maxLen) {
    throw new Error(`${fieldLabel} must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

/**
 * Checks whether a loan is actively blocking a tool from being lent to someone else.
 */
export function isLoanActive(status: LoanStatus): boolean {
  return status === "approved" || status === "overdue";
}

/**
 * Masks an error string so secrets or stack dumps never leak into UI/audit logs.
 */
export function safeErrorMessage(input: string, maxLen = 280): string {
  const redacted = input
    .replace(/(bearer\s+)[a-z0-9._-]+/gi, "$1[REDACTED]")
    .replace(/(sha256=)[a-f0-9]+/gi, "$1[REDACTED]")
    .replace(/(secret|token|password|api[_-]?key)=([^\s&]+)/gi, "$1=[REDACTED]")
    .trim();
  return redacted.slice(0, maxLen) || "Unknown workflow error";
}
