import { showerPilot, subfloorRepairPilot, type WorkItemContent } from "../work-item-pilot";
import { closeoutPunchClean } from "./closeout-punch-clean";
import { demolitionPrep } from "./demolition-prep";
import { electricalServiceRewire } from "./electrical-service-rewire";
import { finishesDrywallPaintTrim } from "./finishes-drywall-paint-trim";
import { flooringTileAndWood } from "./flooring-tile-and-wood";
import { kitchenCabinetsCounters } from "./kitchen-cabinets-counters";
import { mechanicalHvacReplace } from "./mechanical-hvac";
import { plumbingPexRepipe } from "./plumbing-repipe";
import { roofShingleSystem } from "./roof-shingle-system";
import { structuralFraming } from "./structural-framing";

/**
 * The company's planning templates, in the order they were authored.
 *
 * Every entry is an internal plan with a published source behind it, a basis for each cost
 * component and no invented number. The two pilots come first because they were the first two
 * authored - their content and digests are unchanged, so an adoption link already issued still
 * points at exactly what was reviewed.
 */
export const workItemLibrary: WorkItemContent[] = [
  showerPilot,
  subfloorRepairPilot,
  demolitionPrep,
  structuralFraming,
  electricalServiceRewire,
  plumbingPexRepipe,
  mechanicalHvacReplace,
  kitchenCabinetsCounters,
  flooringTileAndWood,
  roofShingleSystem,
  finishesDrywallPaintTrim,
  closeoutPunchClean,
];

export function workItemByTemplateCode(templateCode: string): WorkItemContent | null {
  return workItemLibrary.find((item) => item.templateCode === templateCode) ?? null;
}
