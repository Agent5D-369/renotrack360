import {
  INCHES_PER_FOOT,
  SQUARE_INCHES_PER_SQUARE_FOOT,
  finiteNonNegative,
  inchesToFeet,
  lfTimesHeightToSqFt,
  round,
  sqInchesToSqFeet,
} from "./units";

/** Default ceiling height when a room is measured but no height is recorded. */
export const DEFAULT_WALL_HEIGHT_IN = 96;

export type OpeningKind = "DOOR" | "WINDOW" | "OTHER";

export type AreaOpening = {
  kind: OpeningKind;
  label?: string;
  widthIn: number;
  heightIn: number;
  count: number;
  /**
   * Deduct this opening from wall area. Baseboard is only interrupted by doors, because
   * baseboard normally runs beneath a window.
   */
  deduct: boolean;
};

export type AreaDimensionInput = {
  name: string;
  /**
   * `AREA` needs a length and a width, `LINEAR` needs only a length (exterior walls, fences,
   * cabinet runs) and `UNMEASURED` records a room with no usable dimensions yet.
   */
  mode?: "AREA" | "LINEAR" | "UNMEASURED";
  lengthIn?: number | null;
  widthIn?: number | null;
  heightIn?: number | null;
  openings?: readonly AreaOpening[];
};

export type AreaMeasures = {
  name: string;
  mode: "AREA" | "LINEAR" | "UNMEASURED";
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  floorSqFt: number;
  ceilingSqFt: number;
  perimeterLf: number;
  wallHeightFt: number;
  grossWallSqFt: number;
  openingSqFt: number;
  netWallSqFt: number;
  baseboardLf: number;
  doorCount: number;
  windowCount: number;
  openingCount: number;
  /** Linear wall run used by framing and insulation planning. */
  wallRunLf: number;
};

function normalizeOpenings(openings: readonly AreaOpening[] | undefined): AreaOpening[] {
  if (!openings?.length) return [];
  return openings.map((opening) => ({
    kind: opening.kind,
    label: opening.label,
    widthIn: finiteNonNegative(opening.widthIn, "Opening width"),
    heightIn: finiteNonNegative(opening.heightIn, "Opening height"),
    count: finiteNonNegative(opening.count, "Opening count"),
    deduct: Boolean(opening.deduct),
  }));
}

/**
 * Convert one room or run into the surfaces the takeoff needs. Pure and deterministic so the
 * same measurement always produces the same quantities, and so it can be unit tested without
 * a database.
 */
export function computeAreaMeasures(input: AreaDimensionInput): AreaMeasures {
  const lengthIn = finiteNonNegative(input.lengthIn ?? 0, "Length");
  const widthIn = finiteNonNegative(input.widthIn ?? 0, "Width");
  const heightIn = input.heightIn === null || input.heightIn === undefined
    ? DEFAULT_WALL_HEIGHT_IN
    : finiteNonNegative(input.heightIn, "Height");
  const openings = normalizeOpenings(input.openings);

  const declared = input.mode ?? (lengthIn > 0 && widthIn > 0 ? "AREA" : lengthIn > 0 ? "LINEAR" : "UNMEASURED");
  const mode: AreaMeasures["mode"] =
    declared === "AREA" && lengthIn > 0 && widthIn > 0
      ? "AREA"
      : declared === "LINEAR" && lengthIn > 0
        ? "LINEAR"
        : "UNMEASURED";

  const wallHeightFt = inchesToFeet(heightIn);
  const openingSqFt = round(
    openings
      .filter((opening) => opening.deduct)
      .reduce(
        (sum, opening) =>
          sum + sqInchesToSqFeet(opening.widthIn * opening.heightIn * opening.count),
        0,
      ),
    2,
  );

  if (mode === "UNMEASURED") {
    return {
      name: input.name,
      mode,
      lengthIn,
      widthIn,
      heightIn,
      floorSqFt: 0,
      ceilingSqFt: 0,
      perimeterLf: 0,
      wallHeightFt: round(wallHeightFt, 2),
      grossWallSqFt: 0,
      openingSqFt,
      netWallSqFt: 0,
      baseboardLf: 0,
      doorCount: countOpenings(openings, "DOOR"),
      windowCount: countOpenings(openings, "WINDOW"),
      openingCount: totalOpenings(openings),
      wallRunLf: 0,
    };
  }

  const floorSqFt = mode === "AREA" ? round((lengthIn * widthIn) / SQUARE_INCHES_PER_SQUARE_FOOT, 2) : 0;
  const runLf = mode === "AREA" ? round((2 * (lengthIn + widthIn)) / INCHES_PER_FOOT, 2) : round(lengthIn / INCHES_PER_FOOT, 2);
  const grossWallSqFt = round(lfTimesHeightToSqFt(runLf, heightIn), 2);
  const netWallSqFt = round(Math.max(0, grossWallSqFt - openingSqFt), 2);
  const doorWidthLf = round(
    openings
      .filter((opening) => opening.deduct && opening.kind === "DOOR")
      .reduce((sum, opening) => sum + inchesToFeet(opening.widthIn) * opening.count, 0),
    2,
  );

  return {
    name: input.name,
    mode,
    lengthIn,
    widthIn,
    heightIn,
    floorSqFt,
    ceilingSqFt: floorSqFt,
    perimeterLf: runLf,
    wallHeightFt: round(wallHeightFt, 2),
    grossWallSqFt,
    openingSqFt,
    netWallSqFt,
    baseboardLf: round(Math.max(0, runLf - doorWidthLf), 2),
    doorCount: countOpenings(openings, "DOOR"),
    windowCount: countOpenings(openings, "WINDOW"),
    openingCount: totalOpenings(openings),
    wallRunLf: runLf,
  };
}

function countOpenings(openings: readonly AreaOpening[], kind: OpeningKind): number {
  return round(
    openings.filter((opening) => opening.kind === kind).reduce((sum, opening) => sum + opening.count, 0),
    2,
  );
}

function totalOpenings(openings: readonly AreaOpening[]): number {
  return round(openings.reduce((sum, opening) => sum + opening.count, 0), 2);
}

export function computeTakeoffMeasures(areas: readonly AreaDimensionInput[]): AreaMeasures[] {
  return areas.map(computeAreaMeasures);
}
