import { renovationPhases } from "@/lib/constants";
import {
  computeAreaMeasures,
  type AreaDimensionInput,
  type AreaMeasures,
  type AreaOpening,
} from "./measure";
import {
  deriveMaterialLines,
  deriveSurfaceLines,
  indexQuantities,
  resolveScopeQuantity,
  summarizeMeasures,
  summarySurfaceLines,
  type QuantityLine,
  type QuantityLookup,
} from "./quantities";
import { scopeItemByKey, type ScopeItem } from "./scope-library";

export type TakeoffAreaInput = {
  id: string;
  name: string;
  roomType: string;
  included: boolean;
  mode?: "AREA" | "LINEAR" | "UNMEASURED";
  lengthIn?: number | null;
  widthIn?: number | null;
  heightIn?: number | null;
  openings?: readonly AreaOpening[];
};

export type TakeoffCountInput = {
  key: string;
  label: string;
  unit: string;
  category: string;
  quantity: number;
};

export type TakeoffScopeSelection = {
  itemKey: string;
  /** `null` means the scope applies to the whole takeoff rather than one room. */
  areaId: string | null;
};

export type ResolvedScopeLine = {
  itemKey: string;
  item: ScopeItem;
  areaId: string | null;
  areaName: string | null;
  /** Null when the takeoff does not yet justify a quantity: the estimator must supply one. */
  resolved: ReturnType<typeof resolveScopeQuantity>;
};

export type TakeoffRollup = {
  areas: Array<{ area: TakeoffAreaInput; measures: AreaMeasures; surfaces: QuantityLine[] }>;
  totals: ReturnType<typeof summarizeMeasures>;
  totalSurfaces: QuantityLine[];
  materials: QuantityLine[];
  counts: QuantityLine[];
  scope: ResolvedScopeLine[];
  warnings: string[];
};

export type TakeoffRollupInput = {
  areas: readonly TakeoffAreaInput[];
  counts?: readonly TakeoffCountInput[];
  scope?: readonly TakeoffScopeSelection[];
};

/**
 * Build the complete takeoff picture from raw measurements.
 *
 * Pure by design: the same measurements always produce the same quantities, and nothing here
 * writes to the database or calls a model. The estimator reviews this output, not a black box.
 */
export function buildTakeoffRollup(input: TakeoffRollupInput): TakeoffRollup {
  const warnings: string[] = [];
  const includedAreas = input.areas.filter((area) => area.included);

  const areas = includedAreas.map((area) => {
    const dimensionInput: AreaDimensionInput = {
      name: area.name,
      mode: area.mode,
      lengthIn: area.lengthIn,
      widthIn: area.widthIn,
      heightIn: area.heightIn,
      openings: area.openings,
    };
    const measures = computeAreaMeasures(dimensionInput);
    if (measures.mode === "UNMEASURED") {
      warnings.push(`${area.name} has no usable measurement yet.`);
    }
    return { area, measures, surfaces: deriveSurfaceLines(measures) };
  });

  const totals = summarizeMeasures(areas.map((entry) => entry.measures));
  const totalSurfaces = summarySurfaceLines(totals);
  const materials = deriveMaterialLines(totals);

  const counts = (input.counts ?? []).map<QuantityLine>((entry) => ({
    key: entry.key,
    label: entry.label,
    category: entry.category,
    unit: entry.unit,
    quantity: entry.quantity,
    decimals: Number.isInteger(entry.quantity) ? 0 : 2,
    basis: "Counted on site",
    reviewRequired: false,
    factorNotes: [],
  })).filter((line) => line.quantity > 0);

  const totalSurfaceIndex = indexQuantities(totalSurfaces);
  const materialIndex = indexQuantities(materials);
  const countIndex = indexQuantities(counts);
  const surfaceIndexByArea = new Map(areas.map((entry) => [entry.area.id, indexQuantities(entry.surfaces)]));
  const areaNameById = new Map(areas.map((entry) => [entry.area.id, entry.area.name]));

  const scope: ResolvedScopeLine[] = [];
  for (const selection of input.scope ?? []) {
    const item = scopeItemByKey(selection.itemKey);
    if (!item) {
      warnings.push(`Scope item ${selection.itemKey} is not in the standard library.`);
      continue;
    }
    const areaName = selection.areaId ? areaNameById.get(selection.areaId) ?? null : null;
    if (selection.areaId && areaName === null) continue;

    const lookup: QuantityLookup = selection.areaId
      ? {
          surfaces: surfaceIndexByArea.get(selection.areaId) ?? {},
          // Material conversions are whole-takeoff totals, so they are not offered per room.
          materials: {},
          counts: countIndex,
        }
      : { surfaces: totalSurfaceIndex, materials: materialIndex, counts: countIndex };

    scope.push({
      itemKey: item.key,
      item,
      areaId: selection.areaId,
      areaName,
      resolved: resolveScopeQuantity(item.basis, lookup),
    });
  }

  // The library stores the phase as a plain string; this is a runtime warning against the canonical list,
  // so it is compared as strings rather than narrowing the stored data to the literal union.
  const knownPhases: readonly string[] = renovationPhases;
  for (const line of scope) {
    if (!knownPhases.includes(line.item.phase)) {
      warnings.push(`${line.item.label} references an unrecognized phase (${line.item.phase}).`);
    }
  }

  return { areas, totals, totalSurfaces, materials, counts, scope, warnings };
}
