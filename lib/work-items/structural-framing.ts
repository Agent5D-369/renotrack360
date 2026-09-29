import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Structural and framing: the wood that carries the house.
 *
 * Graded against the American Wood Council's "Details for Conventional Wood Frame Construction", which is
 * the published detail set for exactly this work - joists, studs, headers, blocking, bearing, notching and
 * nailing. Where a change goes beyond conventional framing, an engineer's detail is required and recorded;
 * the template never supplies that judgement.
 */
export const structuralFraming: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-FRAMING-STRUCTURAL",
  name: "Structural and framing",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for conventional wood framing repair and alteration. Adoption retains this plan; each job still needs its own engineering where the work is not conventional, its own inspection records, and a named competent installer.",
  scope: [
    "Removal and replacement or alteration of conventional wood framing - joists, studs, headers, plates and blocking - to a recorded detail, including the bearing, fastening and sheathing that detail requires, and the inspection records for the work.",
    "Conventional wood framing within the building. Engineered structural design, foundation and slab work, steel, and any alteration that changes the load path beyond a conventional detail are scoped separately with their own design authority.",
  ],
  exclusions: [
    "Engineering, shoring design and any judgement about whether a structure is adequate - that is the engineer's recorded opinion, not a template's.",
    "Termite treatment, rot treatment beyond replacing affected material, and finishes, which follow the framing.",
  ],
  assumptions: [
    "Record the existing members and the loads they carry before altering them. Where the condition or the change is not covered by a conventional detail, obtain and record the engineer's detail before work.",
    "Verify the current detail, the local code and the inspection requirements before work. Where the recorded detail does not fit what is found, stop and obtain a reviewed variation.",
    "Flipside QC is named per job. Template adoption is not an engineering opinion, a code approval or permission to cover framing that has not been reviewed.",
  ],
  costInputs: [
    "Measured members: joist and stud counts and lengths, header and beam sizes, sheathing area and the fastening the recorded detail requires.",
    "The actual lumber, sheathing, connectors and fasteners at the current dated supplier quote, including any engineered member the detail names.",
    "Recorded field hours for removal, cutting, fitting, blocking, fastening and re-support at documented replacement rates, including the temporary support the work needs.",
    "Measured waste and disposal from the removed framing, plus any engineer, permit or inspection fee. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer performs the framing; where the jurisdiction or the detail requires an engineer, that engineer is named per job and their detail is retained. Flipside QC reviews the recorded detail, the photographs of the framing in place and the fastening before anything is covered. Template adoption is not a structural certification.",
  source: {
    title: "Details for Conventional Wood Frame Construction (American Wood Council WCD1)",
    url: "https://archive.org/download/ost-engineering-wcd1-300/WCD1-300.pdf",
    edition: "American Wood Council WCD1-300, retrieved copy",
    retrievedAt: "2026-09-29",
    sha256: "3e5ab6df03dabf32d356254865205e5b470294a463a01c2180134b2af608aa24",
    pages: "4-15 (floor and wall framing details: joists, studs, headers, blocking, nailing, sheathing, bearing and notches), 27-32 (bearing and support conditions); the retrieved copy is the American Wood Council publication, and the current edition should be confirmed before relying on a detail",
  },
  steps: [
    {
      key: "existing-record", title: "Record the existing framing and the detail that applies", holdPoint: true, condition: null,
      instructions: "Record the members being altered, what they carry, the spans and the support conditions, then record the detail the repair or alteration follows. Where the work goes beyond a conventional detail, record the engineer's detail and who produced it before any cutting starts.",
      evidence: [evidence("existing-photos", "Existing framing, spans and support conditions", "PHOTO"), evidence("detail-record", "The detail applied and, where required, its engineer", "RECORD")],
      qualityRequirements: ["Spans and bearing are measured, not assumed", "Work beyond a conventional detail has a recorded engineering source"],
      inspectionPoint: true, definitionOfDone: "The existing framing and the detail that applies are recorded, with any required engineer named, before any member is cut.",
    },
    {
      key: "temporary-support", title: "Support the structure before removing anything load-bearing", holdPoint: true, condition: "Required where the work removes or alters a member that carries load. Otherwise record the disposition.",
      instructions: "Install the temporary support the recorded detail requires, in the sequence it requires, and record where it bears and how it is fixed. Remove nothing that carries load before that support is recorded.",
      evidence: [evidence("support-photos", "Temporary support in place and its bearing points", "PHOTO"), evidence("support-record", "Support installed, sequence followed and who directed it", "RECORD")],
      qualityRequirements: ["Support follows the recorded sequence", "Bearing points are recorded, not assumed"],
      inspectionPoint: true, definitionOfDone: "Temporary support is installed as the detail requires and recorded before any load-carrying member is removed.",
    },
    {
      key: "remove-replace", title: "Remove and replace to the recorded detail", holdPoint: false, condition: null,
      instructions: "Remove only what the detail covers, and install the replacement member, header, blocking or infill to the recorded size, position and bearing. Record any deviation and obtain review before covering it.",
      evidence: [evidence("framing-photos", "Framing in place, bearing and blocking before covering", "PHOTO"), evidence("framing-record", "Members installed, their sizes, bearing and any deviation", "RECORD")],
      qualityRequirements: ["Bearing and member sizes match the record", "Deviations are reviewed before covering"],
      inspectionPoint: false, definitionOfDone: "The framing matches the recorded detail and is photographed in place with its bearing before anything covers it.",
    },
    {
      key: "fasten-sheath", title: "Fasten and sheath to the recorded schedule", holdPoint: true, condition: null,
      instructions: "Fasten the members and install the sheathing to the sizes, spacing and edge distances the recorded detail states, including any connectors. Record the actual fastening - type, size and spacing - rather than stating that it was done to code.",
      evidence: [evidence("fastening-record", "Fastener type, size, spacing and any connectors installed", "RECORD"), evidence("fastening-photos", "Fastening and sheathing before covering", "PHOTO")],
      qualityRequirements: ["Fastening is recorded as installed, not as specified", "Sheathing thickness and orientation match the detail"],
      inspectionPoint: true, definitionOfDone: "Fastening and sheathing match the recorded schedule and are photographed before covering.",
    },
    {
      key: "framing-inspection", title: "Close the required inspection", holdPoint: true, condition: "Required where the jurisdiction inspects framing. Otherwise record the disposition.",
      instructions: "Request and record the framing inspection the jurisdiction requires, photograph the framing as inspected and record the result, including any correction and its re-inspection.",
      evidence: [evidence("inspection-record", "Inspection requested, findings and result, with any re-inspection", "RECORD")],
      qualityRequirements: ["The inspection result is recorded, not assumed from a passed verbal check", "Corrections are re-inspected"],
      inspectionPoint: true, definitionOfDone: "The required framing inspection is recorded as passed, with any correction and re-inspection documented.",
    },
    {
      key: "framing-release", title: "Accept the framing record and release the closing work", holdPoint: true, condition: null,
      instructions: "The named reviewer checks the detail, the photographs, the fastening record and the inspection before the work is covered by insulation, drywall or cladding, then records the release decision.",
      evidence: [evidence("framing-release-record", "Named reviewer, evidence reviewed and release decision", "REVIEW")],
      qualityRequirements: ["The reviewer has seen the framing and fastening records", "The release is written before anything covers the framing"],
      inspectionPoint: true, definitionOfDone: "A named reviewer has accepted the framing record and released the closing work in writing.",
    },
  ],
  identity: { trade: "Framing", category: "Conventional wood framing repair and alteration", unit: "each" },
  clientDescription: "Repair or alteration of the home's wood framing to a recorded detail, including the bearing, blocking and fastening that detail requires, and the inspection record before the work is covered.",
  allowances: ["No allowance is implied: the lumber, sheathing, connectors and fasteners are measured from the recorded detail and priced from the current dated supplier quote."],
  costModel: {
    basis: "Priced per job from the measured members and sheathing the recorded detail requires, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded removal, cutting, fitting, blocking, fastening and temporary-support hours at documented replacement rates.",
    materials: "The recorded lumber, sheathing, connectors and fasteners at the current dated supplier quote.",
    equipment: "Temporary support, lifting and cutting equipment this job actually requires.",
    productivity: "Actual installer hours per measured member and per sheathing area, accumulated across completed framing work rather than assumed.",
    waste: "Measured material plus the cutting waste the layout produces.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit or a delivery.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of the framing the repair replaces.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed framing work; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Occupied home and temporary support", "Access to the framing", "Condition found behind the finishes", "Engineering or inspection requirement"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["Demolition has exposed the framing and released the area", "Any required engineering detail exists before cutting", "The finishes that follow are known, so the substrate requirements are clear"],
    successors: ["Rough-in trades and blocking", "Insulation and drywall", "Finishes"],
    tradeResponsibility: "The recorded competent installer performs the framing; any engineer or inspector is named per job; Flipside QC reviews the detail, the fastening record and the inspection before the framing is covered.",
    expectedDuration: "Recorded per job; inspection timing usually sets the close-out of a framing stage rather than the carpentry itself.",
    crewAssumptions: ["One competent framing crew plus a helper for material handling", "QC review time, and a separate visit when inspection interrupts the work"],
    selectionRequirements: ["Member sizes and the recorded detail confirmed before ordering", "Flooring and finished-surface requirements confirmed so blocking is complete"],
    procurementRequirements: ["Lumber, sheathing, connectors and fasteners on site before the affected area is opened", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Building permit and framing inspection recorded before work, including the rough framing inspection before covering"],
  },
});
