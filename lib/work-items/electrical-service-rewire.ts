import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Electrical service and rewire.
 *
 * The workmanship standard for electrical work (NFPA 70, the National Electrical Code) is not freely
 * fetchable, so this definition cites what is: OSHA's construction electrical installation requirements
 * (29 CFR 1926 Subpart K) for the safety and installation rules, and it requires the code edition the
 * jurisdiction has adopted to be recorded per job rather than assumed. The electrical inspection is the
 * authority that actually accepts the work, and it is recorded, not implied.
 */
export const electricalServiceRewire: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-ELECTRICAL-SERVICE-REWIRE",
  name: "Electrical service and rewire",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for a service change and whole-house rewire. Adoption retains this plan; each job still needs its own load calculation, its own licensed electrician, the code edition the jurisdiction has adopted, and its own inspection records.",
  scope: [
    "Replacement of the electrical service and distribution - service equipment, feeders, branch circuits, boxes and devices - to a recorded design, including grounding and bonding, ground-fault and arc-fault protection where required, and the inspection records for the work.",
    "The electrical system only. Utility coordination and the service disconnect or reconnect, any structural work needed for the service, and the patching and painting that follow are scoped separately.",
  ],
  exclusions: [
    "Low-voltage systems, data, security and solar, unless separately scoped with their own design.",
    "Utility-side work and the meter, which are the utility's, and any work an unlicensed person may not legally perform in this jurisdiction.",
  ],
  assumptions: [
    "Record the connected load and the design before buying equipment; a service size is calculated, not copied from the existing panel.",
    "Record the code edition the jurisdiction has adopted and verify the current requirements before work. Where the design does not fit what the house actually contains, stop and obtain a reviewed change.",
    "Flipside QC is named per job, and the licensed electrician's identity and licence number are recorded. Template adoption is not an electrical inspection or a code approval.",
  ],
  costInputs: [
    "Recorded connected load and the circuits designed, because the service size, conductor sizes and device count are what the price rests on.",
    "Measured runs by conductor size, the boxes, devices, fixtures and protective devices actually required, and the grounding and bonding materials.",
    "The current dated supplier quote for the service equipment, panel, breakers, devices and fixtures, including any utility or temporary-power charge.",
    "Recorded field hours for rough-in, trim-out, testing and coordination at documented replacement rates, plus permit and inspection fees. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded licensed electrician performs and tests the work; the jurisdiction's electrical inspector is the authority that accepts it, and that inspection record is retained. Flipside QC reviews the design, the rough-in photographs and the inspection before walls are closed and before the client uses the system. Template adoption is not a licence, an inspection or a code opinion.",
  source: {
    title: "Occupational Safety and Health Standards - Construction: Subpart K, Electrical",
    url: "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-29?subtitle=B&chapter=XVII&part=1926&subpart=K",
    edition: "29 CFR 1926 Subpart K, current eCFR text (installation safety requirements)",
    retrievedAt: "2026-09-29",
    sha256: "b9571e11c07e1939855f24b484b58666255d02237b210edd6f791ac8fa237ad1",
    pages: "sections 1926.400-1926.408: installation safety requirements - wiring design and protection, grounding and bonding, ground-fault protection for personnel, and the requirements for boxes, fittings, switches, receptacles and wiring methods; the eCFR text is cited by section because it is served as HTML. The adopted electrical code (NFPA 70 or its local equivalent) is the workmanship standard and is recorded per job; this source does not replace it",
  },
  steps: [
    {
      key: "design-load", title: "Record the load calculation and the electrical design", holdPoint: true, condition: null,
      instructions: "Record the connected load calculation, the service and feeder sizes it produces, the branch circuits and the protective devices required, and the code edition the jurisdiction has adopted. Record who produced the design and their licence.",
      evidence: [evidence("load-record", "Load calculation, service and circuit design, and the adopted code edition", "RECORD"), evidence("design-review", "Named designer, licence and review before ordering", "REVIEW")],
      qualityRequirements: ["The service size comes from a recorded calculation", "The adopted code edition is recorded rather than assumed"],
      inspectionPoint: true, definitionOfDone: "The load calculation, design, adopted code edition and responsible licensed designer are recorded before equipment is ordered.",
    },
    {
      key: "rough-in", title: "Install the rough-in and photograph it before closing", holdPoint: true, condition: null,
      instructions: "Install the service equipment, feeders, branch circuits, boxes and grounding and bonding to the recorded design. Support and protect the runs, keep boxes square and at the recorded depth, and photograph every wall and device location before anything is closed.",
      evidence: [evidence("rough-photos", "Service, panel, runs, boxes and grounding before closing", "PHOTO"), evidence("rough-record", "Conductors, circuits, devices and any deviation from the design", "RECORD")],
      qualityRequirements: ["Grounding and bonding are installed as designed and photographed", "Every run is recorded before the wall closes"],
      inspectionPoint: true, definitionOfDone: "The rough-in matches the design, with grounding and bonding photographed, and every wall is recorded before closing.",
    },
    {
      key: "rough-inspection", title: "Pass the rough-in inspection", holdPoint: true, condition: null,
      instructions: "Request and record the rough-in inspection, including the panel and service if that is inspected at this stage. Record the findings, any correction, and the re-inspection result before closing walls.",
      evidence: [evidence("rough-inspection-record", "Inspection requested, findings, corrections and result", "RECORD")],
      qualityRequirements: ["The result is a recorded inspection, not a verbal check", "Corrections are re-inspected before closing"],
      inspectionPoint: true, definitionOfDone: "The rough-in inspection is recorded as passed, or the correction and its re-inspection are.",
    },
    {
      key: "trim-out", title: "Install the devices and fixtures and test the circuits", holdPoint: false, condition: null,
      instructions: "Install the devices and fixtures to the recorded design, connect them as the listing and the adopted code require, and test every circuit - including the required ground-fault and arc-fault protection - recording the results rather than stating that everything works.",
      evidence: [evidence("test-record", "Circuit tests, protective-device tests and their results", "RECORD"), evidence("trim-photos", "Panel labelling, device installation and finished trim", "PHOTO")],
      qualityRequirements: ["Protective devices are tested, not just installed", "Panel labelling is photographed and legible"],
      inspectionPoint: false, definitionOfDone: "Devices and fixtures are installed, every circuit and protective device is tested with results recorded, and the panel is labelled and photographed.",
    },
    {
      key: "final-inspection", title: "Close the final inspection and hand over the electrical record", holdPoint: true, condition: null,
      instructions: "Record the final inspection, the utility's energisation where it applies, and hand the client the panel schedule and any required documentation. Record the reviewer and the release before the client uses the system.",
      evidence: [evidence("final-record", "Final inspection result, energisation and documents handed over", "RECORD"), evidence("electrical-release", "Named reviewer and release decision", "REVIEW")],
      qualityRequirements: ["The final inspection is recorded, not assumed from the rough-in", "The client receives the panel schedule"],
      inspectionPoint: true, definitionOfDone: "The final inspection and energisation are recorded, the client holds the panel schedule, and a named reviewer has released the system.",
    },
  ],
  identity: { trade: "Electrical", category: "Service and branch-circuit work", unit: "each" },
  clientDescription: "Replacement of the home's electrical service and wiring, including the load calculation, the circuits designed and installed, the testing of every circuit and protective device, and the inspection records before the system is used.",
  allowances: ["No allowance is implied: the equipment, conductors and devices are designed from the load calculation and priced from the current dated supplier quote."],
  costModel: {
    basis: "Priced per job from the recorded load calculation and circuit design, the measured runs and the devices required, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded rough-in, trim-out, testing and coordination hours at documented replacement rates.",
    materials: "The service equipment, panel, breakers, conductors, boxes, devices, fixtures and grounding materials at the current dated supplier quote.",
    equipment: "Testing equipment, lifts and temporary power this job actually requires.",
    productivity: "Actual electrician hours per circuit and per measured run, accumulated across completed rewires rather than assumed.",
    waste: "Measured conductor and material quantities plus the cutting waste the layout produces.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit for inspection or energisation.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of the replaced service equipment, conductors and devices.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed rewires; until then the estimate rests on the calculated basis above.",
    complexityModifiers: ["Occupied home and temporary power", "Access for the service and runs", "Condition found behind the walls", "Utility coordination or inspection timing"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["Demolition has exposed the routes and released the area", "The load calculation and design exist before equipment is ordered", "Utility coordination requirements are known"],
    successors: ["Insulation and drywall", "Finishes", "Final inspection and client handover"],
    tradeResponsibility: "The recorded licensed electrician performs, tests and certifies the work; the jurisdiction's inspector accepts it; Flipside QC reviews the design, the rough-in record and the inspection before closing and before the client uses the system.",
    expectedDuration: "Recorded per job; utility coordination and inspection windows usually set the pace of the service change.",
    crewAssumptions: ["One licensed electrician plus a helper for rough-in", "QC review time, and a separate trim-out visit after finishes"],
    selectionRequirements: ["Panel, device and fixture selections confirmed before ordering", "Lighting layout and control requirements confirmed before rough-in"],
    procurementRequirements: ["Service equipment and materials on site before the service is isolated", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Electrical permit, utility coordination and the rough-in and final inspections recorded before the relevant stage of work"],
  },
});
