/**
 * KQL input sanitization utilities.
 *
 * Prevents KQL injection by validating and escaping user-supplied values
 * BEFORE they are interpolated into query strings.
 */

/** Validates a balloon_id against the expected format (e.g. "B-001"). */
export function validateBalloonId(value: string): string {
  if (!/^[A-Z]-\d{1,5}$/.test(value)) {
    throw new Error(
      `Invalid balloon_id format: "${value}". Expected pattern like "B-001".`
    );
  }
  return value;
}

/** Validates that a value is a finite positive number and returns it. */
export function validatePositiveNumber(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(
      `Invalid ${name}: must be a finite positive number, got ${String(value)}`
    );
  }
  return value;
}

/**
 * Escapes a string for safe inclusion inside a KQL string literal.
 * Handles backslashes, single quotes, and double quotes.
 */
export function escapeKqlString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"');
}
