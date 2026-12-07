/**
 * Pure integer TWD math helpers using BigInt so core financial calculations
 * have ZERO floating-point rounding drift.
 */

/**
 * Validate and coerce an integer TWD value.
 * Throws if non-finite or non-integer.
 * @param {number|bigint} value
 * @param {string} fieldName
 * @returns {number}
 */
export function requireInt(value, fieldName = 'value') {
  if (typeof value === 'bigint') {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) {
      throw new RangeError(`${fieldName} exceeds safe integer range`);
    }
    return n;
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new TypeError(`${fieldName} must be an integer TWD amount, got: ${value}`);
  }
  return value;
}

/**
 * Validate a non-negative integer TWD amount.
 * @param {number|bigint} value
 * @param {string} fieldName
 * @returns {number}
 */
export function requireNonNegInt(value, fieldName = 'value') {
  const n = requireInt(value, fieldName);
  if (n < 0) {
    throw new RangeError(`${fieldName} must be >= 0, got: ${n}`);
  }
  return n;
}

/**
 * Exact half-away-from-zero integer multiplication and division:
 * round((amount * numerator) / denominator) using BigInt only (0 float ops).
 * @param {number|bigint} amount
 * @param {number|bigint} numerator
 * @param {number|bigint} denominator
 * @returns {number}
 */
export function mulDivRound(amount, numerator, denominator) {
  const a = BigInt(requireInt(amount, 'amount'));
  const num = BigInt(requireInt(numerator, 'numerator'));
  const den = BigInt(requireInt(denominator, 'denominator'));
  if (den <= 0n) {
    throw new RangeError('denominator must be > 0');
  }
  const prod = a * num;
  const neg = prod < 0n;
  const absProd = neg ? -prod : prod;
  const q = absProd / den;
  const r = absProd % den;
  const rounded = r * 2n >= den ? q + 1n : q;
  const signed = neg ? -rounded : rounded;
  const out = Number(signed);
  if (!Number.isSafeInteger(out)) {
    throw new RangeError('Result exceeds safe integer range');
  }
  return out;
}

/**
 * Compute exact integer percentage: round(amount * pct / 100).
 * @param {number} amount
 * @param {number} pct
 * @returns {number}
 */
export function percentOf(amount, pct) {
  return mulDivRound(amount, pct, 100);
}

/**
 * Compute exact per-mille scaling: round(amount * perMille / 1000).
 * Used for DGBAS CPI integer scaling (e.g. 1272 / 1000 = 127.2%).
 * @param {number} amount
 * @param {number} perMille
 * @returns {number}
 */
export function perMilleOf(amount, perMille) {
  return mulDivRound(amount, perMille, 1000);
}

/**
 * Floor division for non-negative integers (e.g. 1/2 spousal claim or statutory shares).
 * @param {number} amount
 * @param {number} denominator
 * @returns {number}
 */
export function divFloor(amount, denominator) {
  const a = BigInt(requireNonNegInt(amount, 'amount'));
  const d = BigInt(requireNonNegInt(denominator, 'denominator'));
  if (d <= 0n) {
    throw new RangeError('denominator must be > 0');
  }
  return Number(a / d);
}

/**
 * Format TWD integer with thousands separators.
 * @param {number} amount
 * @returns {string}
 */
export function formatTwd(amount) {
  const n = requireInt(amount, 'amount');
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}NT$${abs}`;
}
