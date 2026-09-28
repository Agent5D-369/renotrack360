import { TAKEOFF_FACTORS, TAKEOFF_FACTOR_SOURCES } from "./factors";
import type { AreaMeasures } from "./measure";
import { ceilToWhole, formatFeetInches, round } from "./units";

/**
 * A single takeoff quantity line.
 *
 * `key` is stable so scope items, estimates and future memory records can reference the same
 * quantity without depending on the label text.
 */
export type QuantityLine = {
  key: string;
  label: string;
  category: string;
  unit: string;
  quantity: number;
  decimals: number;
  /** Plain-language derivation, kept with the number so the figure can be challenged later. */
  basis: string;
  /** Set when the value is a planning conversion rather than a direct measurement. */
  reviewRequired: boolean;
  factorNotes: string[];
};

export type SurfaceKey = "floor" | "ceiling" | "wall.net" | "wall.gross" | "perimeter" | "baseboard";

export const SURFACE_LABELS: Record<SurfaceKey, string> = {
  floor: "Floor area",
  ceiling: "Ceiling area",
  "wall.net": "Wall area (net of openings)",
  "wall.gross": "Wall area (gross)",
  perimeter: "Wall run / perimeter",
  baseboard: "Baseboard run",
};

export type TakeoffSummary = {
  measuredAreaCount: number;
  floorSqFt: number;
  ceilingSqFt: number;
  wallNetSqFt: number;
  wallGrossSqFt: number;
  perimeterLf: number;
  baseboardLf: number;
  doorCount: number;
  windowCount: number;
  openingCount: number;
};

/** Surfaces are direct physical facts about a measured room, so they are derived per room. */
export function deriveSurfaceLines(measures: AreaMeasures): QuantityLine[] {
  if (measures.mode === "UNMEASURED") return [];
  const detail = measures.mode === "LINEAR"
    ? `${measures.name}: ${formatFeetInches(measures.lengthIn)} run at ${measures.wallHeightFt} ft high`
    : `${measures.name}: ${formatFeetInches(measures.lengthIn)} x ${formatFeetInches(measures.widthIn)} at ${measures.wallHeightFt} ft high`;
  const openingNote = measures.openingCount > 0
    ? `${measures.openingCount} opening${measures.openingCount === 1 ? "" : "s"} deduct ${measures.openingSqFt} sq ft`
    : "no openings recorded";

  return [
    surface("floor", measures.floorSqFt, `${detail}; floor area`),
    surface("ceiling", measures.ceilingSqFt, `${detail}; ceiling area`),
    surface("wall.net", measures.netWallSqFt, `${measures.grossWallSqFt} sq ft gross wall minus ${openingNote}`),
    surface("wall.gross", measures.grossWallSqFt, `${detail}; gross wall area before opening deductions`),
    surface("perimeter", measures.perimeterLf, `${detail}; ${measures.mode === "AREA" ? "perimeter of the room" : "linear wall run"}`),
    surface("baseboard", measures.baseboardLf, `${measures.perimeterLf} LF run minus door openings`),
  ].filter((line) => line.quantity > 0 || line.key === "floor" || line.key === "ceiling");
}

function surface(key: SurfaceKey, quantity: number, basis: string): QuantityLine {
  const isLinear = key === "perimeter" || key === "baseboard";
  return {
    key,
    label: SURFACE_LABELS[key],
    category: "Measurement",
    unit: isLinear ? "LF" : "Sq. Ft.",
    quantity: round(quantity, isLinear ? 1 : 2),
    decimals: isLinear ? 1 : 2,
    basis,
    reviewRequired: false,
    factorNotes: [],
  };
}

/**
 * Aggregate measured surfaces across every room. Material conversions run against the totals so
 * whole-house ordering is not inflated by rounding up independently in each room.
 */
export function summarizeMeasures(measures: readonly AreaMeasures[]): TakeoffSummary {
  const measured = measures.filter((area) => area.mode !== "UNMEASURED");
  const sum = (pick: (area: AreaMeasures) => number) => round(measured.reduce((total, area) => total + pick(area), 0), 2);
  return {
    measuredAreaCount: measured.length,
    floorSqFt: sum((area) => area.floorSqFt),
    ceilingSqFt: sum((area) => area.ceilingSqFt),
    wallNetSqFt: sum((area) => area.netWallSqFt),
    wallGrossSqFt: sum((area) => area.grossWallSqFt),
    perimeterLf: sum((area) => area.perimeterLf),
    baseboardLf: sum((area) => area.baseboardLf),
    doorCount: sum((area) => area.doorCount),
    windowCount: sum((area) => area.windowCount),
    openingCount: sum((area) => area.openingCount),
  };
}

/** Totals as plain surface lines so the same keys resolve whether asked per room or overall. */
export function summarySurfaceLines(summary: TakeoffSummary): QuantityLine[] {
  const scope = `${summary.measuredAreaCount} measured area${summary.measuredAreaCount === 1 ? "" : "s"}`;
  return [
    quantity("floor", SURFACE_LABELS.floor, "Measurement", "Sq. Ft.", summary.floorSqFt, 2, `Total floor area across ${scope}`),
    quantity("ceiling", SURFACE_LABELS.ceiling, "Measurement", "Sq. Ft.", summary.ceilingSqFt, 2, `Total ceiling area across ${scope}`),
    quantity("wall.net", SURFACE_LABELS["wall.net"], "Measurement", "Sq. Ft.", summary.wallNetSqFt, 2, `Total net wall area across ${scope} after opening deductions`),
    quantity("wall.gross", SURFACE_LABELS["wall.gross"], "Measurement", "Sq. Ft.", summary.wallGrossSqFt, 2, `Total gross wall area across ${scope}`),
    quantity("perimeter", SURFACE_LABELS.perimeter, "Measurement", "LF", summary.perimeterLf, 1, `Total wall run across ${scope}`),
    quantity("baseboard", SURFACE_LABELS.baseboard, "Measurement", "LF", summary.baseboardLf, 1, `Total baseboard run across ${scope}`),
  ];
}

/**
 * Convert measured surfaces into orderable material quantities. Every line carries the factor
 * that produced it and is flagged for review, because coverage and waste vary by product and site.
 */
export function deriveMaterialLines(summary: TakeoffSummary): QuantityLine[] {
  if (summary.measuredAreaCount === 0) return [];
  const f = TAKEOFF_FACTORS;
  const drywallArea = summary.wallNetSqFt + summary.ceilingSqFt;
  const sheets = ceilToWhole((drywallArea * (1 + f.drywallWastePercent / 100)) / f.drywallSheetSqFt);
  const mudBuckets = ceilToWhole(sheets / f.sheetsPerMudBucket);
  const tapeRolls = ceilToWhole(sheets / f.sheetsPerTapeRoll);
  const wallPaint = ceilToWhole((summary.wallNetSqFt * f.wallFinishCoats) / f.paintCoverageSqFtPerGallon);
  const ceilingPaint = ceilToWhole((summary.ceilingSqFt * f.ceilingFinishCoats) / f.paintCoverageSqFtPerGallon);
  const primer = ceilToWhole((drywallArea * f.primerCoats) / f.paintCoverageSqFtPerGallon);
  const studs = ceilToWhole((summary.perimeterLf * 12) / f.studSpacingIn) + summary.openingCount * f.studsPerOpening;
  const plates = round(summary.perimeterLf * f.plateLfPerWallLf, 1);

  return [
    quantity(
      "drywall.sheets", "Drywall sheets 4x8", "Drywall", "each", sheets, 0,
      `${drywallArea} sq ft of wall and ceiling plus ${f.drywallWastePercent}% waste at ${f.drywallSheetSqFt} sq ft per sheet`,
      true, [TAKEOFF_FACTOR_SOURCES.sheet, TAKEOFF_FACTOR_SOURCES.sharedWalls],
    ),
    quantity(
      "drywall.mud", "Joint compound, 5 gal", "Drywall", "each", mudBuckets, 0,
      `${sheets} sheets at ${f.sheetsPerMudBucket} sheets per bucket`,
      true, [TAKEOFF_FACTOR_SOURCES.sheet],
    ),
    quantity(
      "drywall.tape", "Joint tape, 500 ft roll", "Drywall", "each", tapeRolls, 0,
      `${sheets} sheets at ${f.sheetsPerTapeRoll} sheets per roll`,
      true, [TAKEOFF_FACTOR_SOURCES.sheet],
    ),
    quantity(
      "paint.wall", "Interior wall paint", "Painting", "gal", wallPaint, 0,
      `${summary.wallNetSqFt} sq ft x ${f.wallFinishCoats} coats at ${f.paintCoverageSqFtPerGallon} sq ft per gallon`,
      true, [TAKEOFF_FACTOR_SOURCES.coverage],
    ),
    quantity(
      "paint.ceiling", "Ceiling paint", "Painting", "gal", ceilingPaint, 0,
      `${summary.ceilingSqFt} sq ft x ${f.ceilingFinishCoats} coats at ${f.paintCoverageSqFtPerGallon} sq ft per gallon`,
      true, [TAKEOFF_FACTOR_SOURCES.coverage],
    ),
    quantity(
      "primer", "Primer", "Painting", "gal", primer, 0,
      `${drywallArea} sq ft x ${f.primerCoats} coat at ${f.paintCoverageSqFtPerGallon} sq ft per gallon`,
      true, [TAKEOFF_FACTOR_SOURCES.coverage],
    ),
    quantity(
      "framing.studs", "Studs 2x4x8", "Framing", "each", studs, 0,
      `${summary.perimeterLf} LF run at ${f.studSpacingIn} in on center plus ${f.studsPerOpening} studs per opening`,
      true, [TAKEOFF_FACTOR_SOURCES.framing, TAKEOFF_FACTOR_SOURCES.sharedWalls, TAKEOFF_FACTOR_SOURCES.stock],
    ),
    quantity(
      "framing.plates", "Plates 2x4", "Framing", "LF", plates, 1,
      `${summary.perimeterLf} LF run x ${f.plateLfPerWallLf} plate lines`,
      true, [TAKEOFF_FACTOR_SOURCES.sharedWalls, TAKEOFF_FACTOR_SOURCES.stock],
    ),
    quantity(
      "insulation.batt", "Insulation, batt", "Insulation", "Sq. Ft.", summary.wallNetSqFt, 0,
      `${summary.wallNetSqFt} sq ft of net wall area`,
      true, [TAKEOFF_FACTOR_SOURCES.sharedWalls],
    ),
  ].filter((line) => line.quantity > 0);
}

export function quantity(
  key: string,
  label: string,
  category: string,
  unit: string,
  value: number,
  decimals: number,
  basis: string,
  reviewRequired = false,
  factorNotes: string[] = [],
): QuantityLine {
  return { key, label, category, unit, quantity: round(value, decimals), decimals, basis, reviewRequired, factorNotes };
}

/** Map a list of quantity lines to `key -> quantity` for scope resolution. */
export function indexQuantities(lines: readonly QuantityLine[]): Record<string, number> {
  const index: Record<string, number> = {};
  for (const line of lines) index[line.key] = round((index[line.key] ?? 0) + line.quantity, 4);
  return index;
}

export type ScopeQuantityBasis =
  | { kind: "SURFACE"; keys: SurfaceKey[]; unit: "Sq. Ft." | "LF" }
  | { kind: "MATERIAL"; key: string }
  | { kind: "COUNT"; key: string }
  | { kind: "MANUAL"; unit: string };

export type QuantityLookup = {
  /** Values available at the scope the line is being resolved for (room surfaces or takeoff totals). */
  surfaces: Record<string, number>;
  /** Material conversions, computed from takeoff totals only. */
  materials: Record<string, number>;
  /** Counted items such as outlets, switches, doors and light fixtures. */
  counts: Record<string, number>;
};

export type ResolvedQuantity = { quantity: number; unit: string; basis: string; reviewRequired: boolean };

/**
 * Resolve a standard scope item to a number. Returning `null` is a first-class outcome: it means
 * the takeoff does not yet hold the measurement or count that would justify a quantity, and the
 * estimator must supply it rather than accept an invented figure.
 */
export function resolveScopeQuantity(basis: ScopeQuantityBasis, lookup: QuantityLookup): ResolvedQuantity | null {
  if (basis.kind === "MANUAL") return null;

  if (basis.kind === "SURFACE") {
    const parts = basis.keys.map((key) => ({ key, value: lookup.surfaces[key] }));
    if (parts.some((part) => part.value === undefined)) return null;
    const total = round(parts.reduce((sum, part) => sum + part.value, 0), 2);
    if (total <= 0) return null;
    return {
      quantity: total,
      unit: basis.unit,
      basis: parts.map((part) => `${SURFACE_LABELS[part.key as SurfaceKey] ?? part.key} ${part.value}`).join(" + "),
      reviewRequired: false,
    };
  }

  if (basis.kind === "MATERIAL") {
    const value = lookup.materials[basis.key];
    if (value === undefined || value <= 0) return null;
    return { quantity: value, unit: "each", basis: `Takeoff material total for ${basis.key}`, reviewRequired: true };
  }

  const value = lookup.counts[basis.key];
  if (value === undefined || value <= 0) return null;
  return { quantity: value, unit: "each", basis: `Counted on site: ${basis.key}`, reviewRequired: false };
}
