import { createHash } from "node:crypto";
import { z } from "zod";

const evidenceSchema = z.object({ key: z.string().min(1), label: z.string().min(1), kind: z.enum(["PHOTO", "RECORD", "REVIEW"]), required: z.literal(true) });
const stepSchema = z.object({
  key: z.string().min(1), title: z.string().min(1), instructions: z.string().min(1),
  holdPoint: z.boolean(), condition: z.string().nullable(), evidence: z.array(evidenceSchema).min(1),
  // The frame asks each ordered step to say what good work looks like, whether a reviewer must see it,
  // and what "finished" means - otherwise a tick in a box is the only record of completion.
  qualityRequirements: z.array(z.string().min(1)).default([]),
  inspectionPoint: z.boolean().default(false),
  definitionOfDone: z.string().min(10),
});
export const workItemSchema = z.object({
  // Identity: what this item is, in the company vocabulary.
  identity: z.object({ trade: z.string().min(1), category: z.string().min(1), unit: z.string().min(1) }),
  // Cost model: the components and their basis. Deliberately no invented numbers, because an unmeasured
  // number gets quoted as though it were known.
  costModel: z.object({
    basis: z.string().min(10), labor: z.string().min(1), materials: z.string().min(1), equipment: z.string().min(1),
    productivity: z.string().min(1), waste: z.string().min(1), mobilization: z.string().min(1), cleanup: z.string().min(1),
    disposal: z.string().min(1), rangeBasis: z.string().min(10), complexityModifiers: z.array(z.string()).default([]),
    marketIndexNote: z.string().min(10),
  }),
  // Scope: what the client is told, kept separate from the internal detail.
  clientDescription: z.string().min(20),
  allowances: z.array(z.string()).min(1),
  // Operations: how this item relates to the rest of the job.
  operations: z.object({
    predecessors: z.array(z.string()).default([]), successors: z.array(z.string()).default([]),
    tradeResponsibility: z.string().min(10), expectedDuration: z.string().min(1), crewAssumptions: z.array(z.string()).min(1),
    selectionRequirements: z.array(z.string()).default([]), procurementRequirements: z.array(z.string()).default([]),
    permitDependencies: z.array(z.string()).default([]),
  }),
  templateCode: z.string().min(1), name: z.string().min(1), edition: z.string().min(1),
  purpose: z.string().min(1), scope: z.array(z.string()).min(1), exclusions: z.array(z.string()).min(1),
  assumptions: z.array(z.string()).min(1), costInputs: z.array(z.string()).min(1),
  reviewerPolicy: z.string().min(1), source: z.object({ title: z.string(), url: z.string().url(), edition: z.string(), retrievedAt: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), pages: z.string() }),
  steps: z.array(stepSchema).min(1),
}).superRefine((value, ctx) => {
  const keys = value.steps.map(step => step.key);
  const evidence = value.steps.flatMap(step => step.evidence.map(item => item.key));
  if (new Set(keys).size !== keys.length || new Set(evidence).size !== evidence.length) ctx.addIssue({ code: "custom", message: "Step and evidence identifiers must be unique." });
});
export type WorkItemContent = z.infer<typeof workItemSchema>;
const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

// An internal scope/QC plan with source pointers, not a substitute installation manual.
const showerPilotContent = {
  templateCode: "FS-SHOWER-KERDI-CURBED", name: "Curbed shower waterproofing", edition: "2026-09-21-v1",
  purpose: "Internal planning template. Adoption retains this plan; each job still needs site-specific scope, qualified installation and documented acceptance.",
  scope: ["Matched Schluter KERDI membrane system, standard prefabricated tray, compatible curb and standard KERDI-DRAIN for a residential non-steam shower.", "Substrate and drain readiness review, waterproofing, pre-cover evidence, water-test record and QC handoff before tile."],
  exclusions: ["Tile, grout, finish fixtures and glass; demolition, structural repair and plumbing relocation unless separately scoped.", "Curbless or steam showers, mortar-bed bases, horizontal or adapter drains, mixed-manufacturer assemblies and other unreviewed substitutions."],
  assumptions: ["Measure the actual site before ordering or pricing; resolve concealed damage through a documented scope change.", "Verify the current manufacturer instructions and applicable project inspection requirements before work. Stop and obtain a reviewed variation when this configuration does not fit.", "Rick is accountable for Flipside QC. Record the actual competent installer and any required licensed-trade or authority reviewer for this job."],
  costInputs: ["Measured membrane area, seam/corner/penetration quantities and specified compatible products, including waste and freight.", "Actual tray, curb and drain selection; current supplier quote and its date.", "Separate field installation, preparation, return-visit and PM/QC hours at documented replacement rates; do not double-count hours.", "Protection, disposal, testing and any required trade/permit costs. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented."],
  reviewerPolicy: "Rick: accountable Flipside QC. Installer competence, trade responsibility and applicable inspection signoffs must be recorded per job. Template adoption is not manufacturer certification, a site inspection or permission to cover failed work.",
  source: { title: "Schluter Shower System Installation Handbook", url: "https://assets.schluter.com/asset/570120892212/document_i2tt9fh4sp2n562jmirhppbv4o/shower-system-installation-handbook.pdf?content-disposition=inline", edition: "04/2026", retrievedAt: "2026-09-21", sha256: "6c7259896f8fab7d34e54a2b4eff307a1f35c12be96e574cacad95a0f8921ea5", pages: "6-7, 22, 24; consult the full handbook for the selected components" },
  steps: [
    { key: "site-release", title: "Confirm scope and responsible people", holdPoint: true, condition: null, instructions: "Record dimensions, selected configuration, installer competence, required inspections and named QC responsibility. Resolve exclusions and open design issues before releasing work.", evidence: [evidence("site-plan", "Measured scope, products and responsible people", "RECORD"), evidence("site-release", "Readiness review and unresolved-issue disposition", "REVIEW")] },
    { key: "substrate", title: "Inspect preparation and substrate", holdPoint: true, condition: null, instructions: "Document substrate condition and suitability against the selected handbook detail. Resolve damage, support, level and required drainage slopes before installation.", evidence: [evidence("substrate-photos", "Wide and detail photos before membrane", "PHOTO"), evidence("substrate-review", "Recorded measurements and substrate acceptance", "REVIEW")] },
    { key: "drain-plan", title: "Confirm drain access and connection sequence", holdPoint: true, condition: null, instructions: "Record whether the waste connection is accessible from below and follow the corresponding order in handbook page 24. Verify the trade responsibility and connection test required for this site.", evidence: [evidence("drain-access", "Access route, connection plan and responsible trade", "RECORD")] },
    { key: "drain-before", title: "Connect drain before tray where access requires it", holdPoint: true, condition: "Required when there is no access from below. Otherwise record the access-based reason for skipping this branch.", instructions: "Complete and document the applicable drain connection before the tray blocks access, following the selected component instructions and inspection requirements.", evidence: [evidence("drain-before-record", "Connection and required test/inspection record, or reviewed branch exclusion", "REVIEW")] },
    { key: "system-install", title: "Install the selected matched system", holdPoint: false, condition: null, instructions: "Use the selected handbook assembly and approved compatible materials. Where access remains below, complete the drain connection in its applicable sequence. Record actual products and any deviation before proceeding.", evidence: [evidence("product-record", "Product identifiers, batch/date where available and installed configuration", "RECORD"), evidence("installation-photos", "Tray, curb, drain and wall installation before concealment", "PHOTO")] },
    { key: "pre-cover", title: "Review waterproofing before covering", holdPoint: true, condition: null, instructions: "Review membrane coverage, seams, corners, penetrations and drain transitions against the selected details. Record required overlaps and slopes. Keep each failed or uncertain item open until corrected and re-reviewed.", evidence: [evidence("detail-photos", "Labeled seams, corners, penetrations and drain details", "PHOTO"), evidence("pre-cover-review", "QC findings, measurements and correction acceptance", "REVIEW")] },
    { key: "cure", title: "Record curing readiness for testing", holdPoint: true, condition: null, instructions: "Record completion time and conditions. Allow at least 24 hours after KERDI installation before water testing under normal conditions, and longer when conditions or product instructions require it.", evidence: [evidence("cure-log", "Installation finish, conditions and earliest permitted test time", "RECORD")] },
    { key: "water-test", title: "Document the water test", holdPoint: true, condition: null, instructions: "Use the manufacturer test guidance and applicable inspection requirements. Record plug check, marked water level, start/end times, observations and results. A failed or inconclusive result requires correction and a new documented test before release.", evidence: [evidence("water-test-photos", "Dated start and end water-level evidence", "PHOTO"), evidence("water-test-record", "Test duration, observations, result and required inspection", "RECORD")] },
    { key: "tile-release", title: "Accept the record before tile", holdPoint: true, condition: null, instructions: "Rick or the recorded authorized QC reviewer checks the evidence and issue resolution, plus any required authority acceptance. Record the release decision before tile starts; a checklist alone is not proof of acceptance.", evidence: [evidence("final-qc", "Named reviewer, date, evidence reviewed and release decision", "REVIEW")] },
  ],
};

// Per-step quality and completion, kept beside the seed so the operational detail reads in one place.
const stepQuality: Record<string, string[]> = {
  "site-release": [
    "Dimensions and selected configuration recorded before ordering",
    "Named installer competence and required inspections recorded"
  ],
  "substrate": [
    "Substrate flatness and drainage slope measured rather than eyeballed",
    "Unresolved damage or support issues left open, never covered"
  ],
  "drain-plan": [
    "Access route confirmed on site",
    "Responsible trade named for the waste connection"
  ],
  "drain-before": [
    "Connection completed before the tray blocks access where access is only from above",
    "Required test or inspection recorded"
  ],
  "system-install": [
    "Only matched, compatible system components installed",
    "Actual products recorded with batch or date where available"
  ],
  "pre-cover": [
    "Seams, corners, penetrations and drain transitions reviewed against the selected details",
    "Required overlaps and slopes recorded"
  ],
  "cure": [
    "Installation completion and site conditions recorded",
    "Earliest permitted test time stated from the product instructions"
  ],
  "water-test": [
    "Water level marked and dated at start and end",
    "Failed or inconclusive results corrected and retested, never passed by assumption"
  ],
  "tile-release": [
    "Recorded reviewer has seen the evidence",
    "Release decision written before tile starts"
  ]
};
const stepDefinitionOfDone: Record<string, string> = {
  "site-release": "Measured scope, selected products and named responsible people are recorded, and every open design issue has a disposition.",
  "substrate": "Substrate condition and suitability are documented against the selected detail, with every corrective item closed or explicitly open.",
  "drain-plan": "The drain connection sequence for this site is written down with the responsible trade named.",
  "drain-before": "The connection and any required test are recorded before access is lost, or the access-based reason for skipping the branch is recorded and reviewed.",
  "system-install": "The installed assembly matches the selected system, and the actual products are recorded with any deviation noted.",
  "pre-cover": "Membrane coverage, seams, corners, penetrations and transitions are photographed and accepted before anything covers them.",
  "cure": "Installation time and conditions are recorded, and the earliest permitted test time is stated.",
  "water-test": "A dated test with marked levels, duration, observations and a passing result is on file, or the item stays open.",
  "tile-release": "A named reviewer has accepted the evidence, and the release decision is recorded before tile begins."
};

export const showerPilot: WorkItemContent = workItemSchema.parse({
  ...showerPilotContent,
  identity: { trade: "Tile and waterproofing", category: "Wet area waterproofing", unit: "each" },
  clientDescription: "Waterproofing for a curbed, non-steam residential shower using one matched membrane system, including the pre-cover review and water test that show it was done properly before tile covers it.",
  allowances: ["No material allowance is implied: the selected tray, curb, drain and membrane are priced from the current supplier quote for this job."],
  costModel: {
    basis: "Priced per job from measured membrane area, the actual selected components and recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded field installation, preparation and return-visit hours at documented replacement rates.",
    materials: "The selected matched system components and compatible accessories at the current, dated supplier quote.",
    equipment: "Only equipment this site actually requires, such as mixing or test equipment.",
    productivity: "Actual installer hours per measured area, accumulated across completed jobs rather than assumed.",
    waste: "Measured membrane area plus the seam, corner and penetration quantities the selected details require.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Disposal of removed or waste material where the job produces it.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed jobs; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Access and occupancy", "Finish level", "Concealed or damaged conditions found on site", "Schedule compression"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["Framing and substrate preparation accepted", "Plumbing rough-in and drain location verified", "Tile selection confirmed, because pattern and trim constrain the layout"],
    successors: ["Tile and finish installation", "Fixture set and final clean"],
    tradeResponsibility: "The recorded competent installer performs the waterproofing; plumbing connection responsibility is named per job; Flipside QC reviews and releases before anything is covered.",
    expectedDuration: "Recorded per job; the cure period alone needs at least 24 hours before water testing under normal conditions.",
    crewAssumptions: ["One competent waterproofing installer plus QC review time", "Access to water for testing and a protected drying period"],
    selectionRequirements: ["Tray, curb, drain and membrane selections confirmed before ordering", "Tile pattern and trim confirmed before layout"],
    procurementRequirements: ["Matched system components on site before work starts", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Any plumbing or inspection requirement applicable to this jurisdiction recorded before work"],
  },
  steps: showerPilotContent.steps.map(step => ({
    ...step,
    qualityRequirements: stepQuality[step.key] ?? [],
    inspectionPoint: step.holdPoint,
    definitionOfDone: stepDefinitionOfDone[step.key] ?? "Reviewed and accepted by the recorded QC reviewer.",
  })),
});

// Ordered work for a concealed water-damaged floor, discovered when the floor is opened. The same
// contract as the shower pilot applies: no price, a basis for every cost component, and a named
// reviewer for every hold point.
const subfloorRepairContent = {
  templateCode: "FS-SUBFLOOR-WET-REPAIR", name: "Wet subfloor and floor-framing repair", edition: "2026-09-24-v1",
  purpose: "Internal planning template for repairing floor sheathing and framing damaged by a concealed leak, discovered when a floor is opened. Adoption retains this plan; each job still needs its own engineered repair detail, moisture readings, named installer and inspection records.",
  scope: ["Assessment and measurement of wetting, removal and disposal of material that cannot recover, drying verification, repair of sheathing and framing to the job's recorded detail, and the release record that lets the covering work start.", "The repair of an existing floor assembly only; it does not design a new structural system or replace an engineered detail."],
  exclusions: ["The leak source itself unless separately scoped and approved, foundation or beam repair, and any structural alteration beyond the recorded repair detail.", "Decorative finishes, tile and waterproofing, which follow this repair and are scoped separately."],
  assumptions: ["Measure the opened area before pricing or ordering; treat every figure here as a basis for measurement, not a quantity.", "Obtain and record the engineer's or builder's repair detail for this job before structural repair. Stop and obtain a reviewed variation when the recorded detail does not fit what the floor actually shows.", "Record the moisture acceptance threshold and the drying method for this job. Verify the current guidance and applicable project inspection requirements before work; when guidance and this template disagree, follow the guidance and record the difference.", "Flipside's QC responsibility is named per job. Template adoption is not an engineering judgment, a site inspection or permission to cover unrepaired framing."],
  costInputs: ["Measured sheathing area, joist length and count, and the fastening the recorded detail requires, including waste and freight.", "Actual panel, joist, fastener and connector selections at the current dated supplier quote.", "Recorded field hours for removal, drying verification, repair and re-support at documented replacement rates; do not double-count hours between this item and the waterproofing item it precedes.", "Measured disposal volume and dumpster cost, drying equipment and monitoring hours, and any separately scoped permit or re-inspection time. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented."],
  reviewerPolicy: "The recorded competent installer performs the repair; the repair detail's source of authority is named per job; Flipside QC reviews the moisture readings, the photographs and the repair record and releases the dependent waterproofing before anything covers the repair.",
  source: { title: "Moisture Control Guidance for Building Design, Construction and Maintenance", url: "https://www.epa.gov/sites/default/files/2014-08/documents/moisture-control.pdf", edition: "EPA 402-F-13053, December 2013", retrievedAt: "2026-09-24", sha256: "5e3b1e39fe83ecc981d8e87b5cc9778c03eb5f6a9c45cb9486f9700ceb1a9e47", pages: "24 (water travels along floor joists); 54-55 (concealed leaks and hard-to-access damage); 87 (inspection, repair or replacement and documenting the response); consult the full guidance for the selected repair" },
  steps: [
    { key: "damage-map", title: "Assess and map the damage before repairing", holdPoint: true, condition: null,
      instructions: "Record moisture readings, the measured extent of soft, delaminated or swollen sheathing, the affected joist ends, and the source of the wetting. Separate material that can dry in place from material that must be removed, and record where the water came from before anything is closed.",
      evidence: [evidence("damage-photos", "Wide and detail photos of the opened floor, the joists and the leak source", "PHOTO"), evidence("damage-map", "Moisture readings, measured extent, identified source and the removal or drying decision", "RECORD")] },
    { key: "remove-and-dispose", title: "Remove and dispose of material that cannot recover", holdPoint: false, condition: null,
      instructions: "Remove the sheathing and framing identified for removal, protect the area below and around the work, and record what was removed, how it was disposed of, and what was retained because it can recover.",
      evidence: [evidence("removal-record", "Removed material, disposal and the retained material left to dry", "RECORD"), evidence("removal-photos", "Photographs after removal showing the extent actually opened", "PHOTO")] },
    { key: "drying-verified", title: "Verify the framing is dry before the repair is closed", holdPoint: true, condition: null,
      instructions: "Record the drying method, the elapsed period and the moisture readings against this job's acceptance threshold. Extend the drying period rather than closing over framing that has not reached it.",
      evidence: [evidence("dryness-readings", "Acceptance threshold, drying method and the readings that meet it", "RECORD")] },
    { key: "joist-repair", title: "Repair the framing to the recorded detail", holdPoint: true, condition: null,
      instructions: "Carry out the repair exactly as the job's recorded engineered or builder's detail states, including the sistering length, fastening schedule and bearing. Record any deviation and obtain review before proceeding.",
      evidence: [evidence("repair-photos", "The completed repair in place before any covering", "PHOTO"), evidence("repair-record", "The repair detail used, materials and fastening actually installed", "RECORD"), evidence("repair-review", "Named reviewer acceptance of the repair detail and photographs", "REVIEW")] },
    { key: "sheathing-install", title: "Install the new sheathing to the recorded schedule", holdPoint: false, condition: null,
      instructions: "Install the selected panel to the thickness, span rating, panel direction, gap and fastening the recorded detail and the panel's current instructions require. Record the actual panel, its thickness and the fastening used.",
      evidence: [evidence("panel-record", "Panel type, thickness, span rating and the fastening actually installed", "RECORD"), evidence("sheathing-photos", "The installed sheathing and its joints before covering", "PHOTO")] },
    { key: "plumbing-resupport", title: "Re-support and confirm the plumbing in the repair", holdPoint: false, condition: null,
      instructions: "Re-support, protect and test the plumbing that passes through the repair, and record the responsible trade and the result. Stop and obtain approval when the plumbing must be altered beyond the recorded repair.",
      evidence: [evidence("plumbing-record", "Responsible trade, re-support performed and the test or check result", "RECORD")] },
    { key: "surround-rebuild", title: "Rebuild the surrounding substrate for the covering work", holdPoint: true, condition: null,
      instructions: "Rebuild the wall or window surround and the substrate the following waterproofing and tile work depends on, to the flatness, support and clearances that work requires. Record the substrate condition before it is covered.",
      evidence: [evidence("surround-photos", "The rebuilt surround and substrate before covering", "PHOTO"), evidence("surround-review", "Reviewer acceptance of the substrate against the following scope's requirements", "REVIEW")] },
    { key: "repair-release", title: "Accept the repair record and release the covering work", holdPoint: true, condition: null,
      instructions: "The named QC reviewer checks the readings, the photographs, the repair record and any required authority acceptance, then records the release decision before waterproofing or tile starts. A checklist alone is not proof of acceptance.",
      evidence: [evidence("repair-release-record", "Named reviewer, date, evidence reviewed and the release decision", "REVIEW")] }
  ]
};

const subfloorRepairQuality: Record<string, string[]> = {
  "damage-map": ["Moisture readings recorded against a stated threshold", "The leak source identified, not assumed away"],
  "remove-and-dispose": ["Only material that cannot recover is removed", "The extent actually opened is photographed"],
  "drying-verified": ["Readings meet the recorded threshold before closing", "The drying method and elapsed period are recorded"],
  "joist-repair": ["The repair matches the recorded detail", "Any deviation is reviewed before covering"],
  "sheathing-install": ["Panel thickness, span rating and fastening match the recorded requirement", "Joints and gaps are recorded before covering"],
  "plumbing-resupport": ["The responsible trade is named", "The check or test result is recorded, not assumed"],
  "surround-rebuild": ["Substrate flatness and support suit the following scope", "The substrate is recorded before it is covered"],
  "repair-release": ["The reviewer has seen the evidence", "The release decision is written before covering work starts"]
};
const subfloorRepairDone: Record<string, string> = {
  "damage-map": "The measured extent, the readings and the source of the wetting are recorded, and every area is decided as dry-in-place or remove.",
  "remove-and-dispose": "Removal, disposal and the retained material are recorded with photographs of the extent actually opened.",
  "drying-verified": "Recorded readings meet this job's acceptance threshold, or the drying period is extended rather than closed over.",
  "joist-repair": "The repair matches the job's recorded detail and a named reviewer has accepted the record and photographs.",
  "sheathing-install": "The installed panel and fastening match the recorded requirement and are photographed before covering.",
  "plumbing-resupport": "The plumbing is re-supported, the responsible trade is named and the result is recorded.",
  "surround-rebuild": "The rebuilt substrate meets the following scope's requirements and is recorded before covering.",
  "repair-release": "A named reviewer has accepted the whole repair record and released the covering work in writing."
};

export const subfloorRepairPilot: WorkItemContent = workItemSchema.parse({
  ...subfloorRepairContent,
  identity: { trade: "Carpentry and structural repair", category: "Floor sheathing and framing repair", unit: "each" },
  clientDescription: "Repair of floor sheathing and framing that was damaged by a concealed leak, including the moisture readings, removal, repair and release records that show the floor was repaired properly before anything covers it.",
  allowances: ["No material allowance is implied: the panel, joist, fastener and connector quantities are measured from the opened floor and priced from the current dated supplier quote for this job."],
  costModel: {
    basis: "Priced per repair from the measured opened area, the joists and fasteners the recorded detail requires, and recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded removal, drying-monitoring, repair, re-support and QC hours at documented replacement rates.",
    materials: "The selected sheathing, framing material, fasteners and connectors at the current dated supplier quote.",
    equipment: "Drying and monitoring equipment, and any temporary support this site actually requires.",
    productivity: "Actual installer hours per measured area and per joist, accumulated across completed repairs rather than assumed.",
    waste: "Measured area plus the cutting and damage allowance the recorded panel layout produces.",
    mobilization: "Mobilization and site setup recorded when the repair needs a separate visit or a return visit to dry.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Measured disposal volume for removed sheathing, framing and affected debris.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed repairs; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Access and occupancy", "Concealed or further damage found behind the repair", "Rush schedule or occupied space below", "Engineered detail or inspection requirement"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The leak source is stopped or separately approved", "The floor is opened and the damage is measurable", "The covering scope that depends on this repair is known, so the substrate requirements are clear"],
    successors: ["Waterproofing and pre-cover review", "Tile and finish work", "Final floor finishes"],
    tradeResponsibility: "The recorded competent installer performs removal and repair; any plumbing re-support is named per job; the source of the structural repair detail is named per job; Flipside QC reviews the readings and the repair record and releases the covering work.",
    expectedDuration: "Recorded per job; drying and monitoring alone can require a return visit before the repair is closed.",
    crewAssumptions: ["One competent carpenter plus removal labor", "QC review time, and drying or monitoring time when the framing must recover in place"],
    selectionRequirements: ["Sheathing thickness, span rating and fastening confirmed before ordering", "The following covering scope's substrate requirements confirmed before the surround is rebuilt"],
    procurementRequirements: ["Sheathing, framing material and connectors on site before the repair is closed", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Any structural or inspection requirement applicable to this jurisdiction recorded before work, including re-inspection of work already inspected"],
  },
  steps: subfloorRepairContent.steps.map(step => ({
    ...step,
    qualityRequirements: subfloorRepairQuality[step.key] ?? [],
    inspectionPoint: step.holdPoint,
    definitionOfDone: subfloorRepairDone[step.key] ?? "Reviewed and accepted by the recorded QC reviewer.",
  })),
});

export function workItemDigest(content: WorkItemContent) {
  return createHash("sha256").update(JSON.stringify(workItemSchema.parse(content))).digest("hex");
}
