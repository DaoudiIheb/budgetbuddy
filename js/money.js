/**
 * @module money
 * Money helpers. Every amount in BudgetBuddy is an integer number of millimes
 * (1 TND = 1000 millimes), so we never do floating-point maths on money.
 * This module has no DOM code.
 */

/** Number of millimes in one Tunisian dinar. */
export const MILLIMES_PER_TND = 1000;

/** Largest amount accepted in a form: 10 000 TND. */
export const MAX_AMOUNT = 10000 * MILLIMES_PER_TND;

const MESSAGES = Object.freeze({
  empty: 'Please enter an amount.',
  notPositive: 'The amount must be more than 0.',
  invalid: 'Please enter a valid amount, like 12.500.',
  tooBig: "That's a very big amount. Please check it.",
});

/**
 * Parse what the user typed into an amount in millimes.
 * Accepts "12", "12.5", "12.500", "12,500" (comma as decimal mark) and spaces between thousands.
 * @param {string} input Raw text from an input field.
 * @param {{max?: number}} [options] Largest allowed amount in millimes.
 * @returns {{ok: true, value: number} | {ok: false, error: string}}
 */
export function parseAmount(input, { max = MAX_AMOUNT } = {}) {
  const raw = String(input ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (raw === '') return { ok: false, error: MESSAGES.empty };
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(raw)) return { ok: false, error: MESSAGES.invalid };

  const negative = raw.startsWith('-');
  const unsigned = raw.replace(/^[+-]/, '');
  const [intPart, fracPart = ''] = unsigned.split('.');
  if (fracPart.length > 3) return { ok: false, error: MESSAGES.invalid };

  const value = Number(intPart || '0') * MILLIMES_PER_TND + Number(fracPart.padEnd(3, '0'));
  if (negative || value <= 0) return { ok: false, error: MESSAGES.notPositive };
  if (!Number.isSafeInteger(value) || value > max) return { ok: false, error: MESSAGES.tooBig };
  return { ok: true, value };
}

/**
 * Format millimes for display, e.g. 12500 -> "12.500 TND", 1250000 -> "1 250.000 TND".
 * @param {number} millimes Amount in millimes (may be negative).
 * @param {{unit?: boolean}} [options] Set unit to false to leave out " TND".
 * @returns {string}
 */
export function formatTND(millimes, { unit = true } = {}) {
  const value = Math.round(Number(millimes) || 0);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const whole = String(Math.floor(abs / MILLIMES_PER_TND)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const frac = String(abs % MILLIMES_PER_TND).padStart(3, '0');
  return `${sign}${whole}.${frac}${unit ? ' TND' : ''}`;
}

/**
 * Format millimes for an input field (no grouping, no unit), e.g. 12500 -> "12.500".
 * @param {number} millimes
 * @returns {string}
 */
export function toInputValue(millimes) {
  const abs = Math.abs(Math.round(Number(millimes) || 0));
  return `${Math.floor(abs / MILLIMES_PER_TND)}.${String(abs % MILLIMES_PER_TND).padStart(3, '0')}`;
}

/**
 * Whole percentage of part in whole, rounded down and limited to 0..100.
 * Example: percentOf(20000, 80000) === 25.
 * @param {number} part
 * @param {number} whole
 * @returns {number}
 */
export function percentOf(part, whole) {
  if (!whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((part * 100) / whole)));
}
