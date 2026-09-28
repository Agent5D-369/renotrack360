/**
 * Dimension and unit helpers for the takeoff engine.
 *
 * FlipSide field sheets record feet and inches separately and store total inches
 * (the "Total In" column of the SOW/QUANTITIES workbook), so total inches are the
 * canonical internal length unit. Derived surfaces are reported in square feet and
 * runs in linear feet, which is what material conversions and supplier ordering expect.
 */

export const INCHES_PER_FOOT = 12;
export const SQUARE_INCHES_PER_SQUARE_FOOT = 144;

export class TakeoffInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TakeoffInputError";
  }
}

/** Reject negatives, NaN, Infinity and non-numeric strings instead of silently coercing to zero. */
export function finiteNonNegative(value: unknown, label: string): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new TakeoffInputError(`${label} must be a number of zero or more.`);
  }
  return parsed;
}

/** Convert a feet/inches pair to total inches. Inches are normalized when they exceed twelve. */
export function feetInchesToInches(feet: unknown, inches: unknown = 0): number {
  const f = finiteNonNegative(feet, "Feet");
  const i = finiteNonNegative(inches, "Inches");
  return round(f * INCHES_PER_FOOT + i, 4);
}

export function inchesToFeetInches(totalInches: number): { feet: number; inches: number } {
  const safe = finiteNonNegative(totalInches, "Length");
  const feet = Math.floor(safe / INCHES_PER_FOOT);
  return { feet, inches: round(safe - feet * INCHES_PER_FOOT, 4) };
}

/** Human label such as `13' 10"`. Fractional inches keep one decimal place. */
export function formatFeetInches(totalInches: number): string {
  const { feet, inches } = inchesToFeetInches(totalInches);
  const inchLabel = Number.isInteger(inches) ? String(inches) : inches.toFixed(1);
  return `${feet}' ${inchLabel}"`;
}

export function inchesToFeet(totalInches: number): number {
  return finiteNonNegative(totalInches, "Length") / INCHES_PER_FOOT;
}

export function sqInchesToSqFeet(squareInches: number): number {
  return finiteNonNegative(squareInches, "Area") / SQUARE_INCHES_PER_SQUARE_FOOT;
}

export function lfTimesHeightToSqFt(lengthFeet: number, heightInches: number): number {
  return finiteNonNegative(lengthFeet, "Length") * inchesToFeet(heightInches);
}

/** Half-up rounding to a fixed number of decimal places, immune to binary float drift. */
export function round(value: number, places = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** places;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor;
}

/** Round up to whole units. Used for discrete material counts such as sheets and cans. */
export function ceilToWhole(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.ceil(round(value, 6));
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
