/**
 * Planning factors that convert measured surfaces into orderable quantities.
 *
 * These are deliberately declared in one place and surfaced with every derived line so an
 * estimator can see, challenge and override the basis. They are industry planning defaults
 * rather than vendor guarantees: coverage varies by product, substrate, thickness and
 * applicator, so each derived line is marked for review before it is used to price a job.
 */

export const TAKEOFF_FACTOR_SOURCES = {
  sheet:
    "Standard 4 ft x 8 ft gypsum board = 32 sq ft per sheet; 10% cutting waste is a common planning allowance.",
  coverage:
    "Paint and primer coverage planning figures assume 350 sq ft per gallon at one coat on a sealed surface.",
  framing:
    'Framing planning assumes studs at 16 in on center plus two extra studs per cased opening. Verify against the approved plan set.',
  sharedWalls:
    "Room perimeter counts shared walls in each room, so framing and insulation from perimeter are upper-bound planning values.",
  stock:
    "Stock lengths assume common 8 ft studs and 16 ft trim stock. Confirm local supplier lengths before ordering.",
} as const;

export const TAKEOFF_FACTORS = {
  /** Usable area of one 4 ft x 8 ft gypsum board sheet. */
  drywallSheetSqFt: 32,
  /** Cutting and breakage allowance applied before converting wall area to sheets. */
  drywallWastePercent: 10,
  /** Sheets of board per 5 gallon bucket of all-purpose joint compound (planning). */
  sheetsPerMudBucket: 4,
  /** Sheets of board per 500 ft roll of joint tape (planning). */
  sheetsPerTapeRoll: 8,
  /** Square feet covered by one gallon at one coat. */
  paintCoverageSqFtPerGallon: 350,
  /** Finish coats on interior walls over primer. */
  wallFinishCoats: 2,
  /** Finish coats on ceilings over primer. */
  ceilingFinishCoats: 2,
  /** Primer coats on new or repaired surfaces. */
  primerCoats: 1,
  /** Stud spacing in inches on center. */
  studSpacingIn: 16,
  /** Extra studs per cased opening for jambs and headers. */
  studsPerOpening: 2,
  /** Wall plates (top and bottom) in linear feet per linear foot of wall run. */
  plateLfPerWallLf: 3,
  /** Waste allowances by flooring type, as percentages. */
  flooringWastePercent: {
    LUXURY_VINYL: 8,
    LAMINATE: 8,
    TILE: 10,
    CARPET: 10,
    HARDWOOD: 10,
    OTHER: 10,
  } as const,
} as const;

export type FlooringKind = keyof typeof TAKEOFF_FACTORS.flooringWastePercent;

export function flooringWastePercent(kind: FlooringKind): number {
  return TAKEOFF_FACTORS.flooringWastePercent[kind] ?? TAKEOFF_FACTORS.flooringWastePercent.OTHER;
}
