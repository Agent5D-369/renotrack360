import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Demolition and preparation: taking a house apart without hurting anyone or the parts that stay.
 *
 * Graded against OSHA's construction demolition standard (29 CFR 1926 Subpart T), which is the federal
 * requirement for preparatory operations, protecting adjacent structures and employees, and how material is
 * removed. Anything the standard leaves to a project engineer or the authority having jurisdiction is
 * recorded per job rather than assumed here.
 */
export const demolitionPrep: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-DEMO-PREP",
  name: "Demolition and preparation",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for selective demolition and site preparation before the trades start. Adoption retains this plan; each job still needs its own survey, its own engineered or competent direction where the standard requires one, and its own disposal and inspection records.",
  scope: [
    "A survey of what is being removed and what is staying, protection of the parts that stay and of adjacent structures, removal of the identified material to the recorded extent, and the debris handling and disposal records.",
    "Interior selective demolition and preparation only. Structural alteration, hazardous material abatement, and any work the standard requires an engineer or a competent person to direct are scoped and recorded separately.",
  ],
  exclusions: [
    "Asbestos, lead, mould and other hazardous-material abatement, which is its own scope with its own certified contractor and records.",
    "Structural design, shoring design, and removal that changes how the building carries load - the standard requires these to be directed by a qualified person, and this template does not supply that judgement.",
  ],
  assumptions: [
    "Survey and record the extent before removing anything; this template tells you what to record, not what you will find.",
    "Verify the current standard, the local requirements and any required abatement before work. Where a utility is involved, it is disconnected and the disconnection recorded before demolition starts.",
    "Flipside QC is named per job. Template adoption is not a demolition permit, a structural judgement or permission to remove anything not identified on the record.",
  ],
  costInputs: [
    "Measured or counted extent being removed - area, run, fixture or item count - because the price rests on what actually comes out.",
    "Protection materials actually used, and any temporary shoring, dust control or containment the job requires.",
    "Measured haul-away: number and size of containers, trips and the disposal facility actually used, including any separate abatement or special-waste charge.",
    "Recorded field hours for protection, removal and clean-up at documented replacement rates, plus permit, inspection and utility-disconnection costs. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent person directs the operation and is named per job, with any required engineer or abatement contractor named alongside. Flipside QC reviews the survey record, the protection photographs, the removal extent actually achieved and the disposal records before the following trade starts. Template adoption is not a permit, an engineer's opinion or a hazardous-material clearance.",
  source: {
    title: "Occupational Safety and Health Standards - Construction: Subpart T, Demolition",
    url: "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-29?subtitle=B&chapter=XVII&part=1926&subpart=T",
    edition: "29 CFR 1926 Subpart T, current eCFR text",
    retrievedAt: "2026-09-29",
    sha256: "7734eebe93b62f2ef64c1f99f967dcb59bac74f7ba34f7cb0d030a34ec2d202b",
    pages: "sections 1926.850-1926.860: preparatory operations and the survey an engineer or competent person directs, utility disconnection, protection of adjacent structures and employees, removal of walls, floors and material (including where the structure is weakened), chutes and floor openings, and mechanical demolition; the eCFR text is cited by section because it is served as HTML; consult the current text and the authority having jurisdiction",
  },
  steps: [
    {
      key: "survey", title: "Survey and record what is removed and what stays", holdPoint: true, condition: null,
      instructions: "Record the extent to be removed and the condition of what remains, including the part of the structure that carries load after the removal. Where the standard requires an engineer's or competent person's direction, record who directed it. Photograph the area before anything is touched.",
      evidence: [evidence("survey-photos", "Existing conditions and the extent to be removed", "PHOTO"), evidence("survey-record", "Extent, what stays, load-carrying structure and who directed the operation", "RECORD")],
      qualityRequirements: ["The survey names what stays as well as what goes", "Any required engineer or competent person is named before work starts"],
      inspectionPoint: true, definitionOfDone: "The extent to be removed, the structure that stays, and the authority directing the operation are recorded and photographed before any removal.",
    },
    {
      key: "hazard-screen", title: "Screen for hazardous material and required abatement", holdPoint: true, condition: null,
      instructions: "Record what the survey found or presumed about asbestos, lead and other hazardous material for this building's age and construction, and record the abatement, clearance or written determination that applies. Do not begin removal that disturbs presumed hazardous material before that record exists.",
      evidence: [evidence("hazard-record", "Findings or presumptions, and the abatement or clearance that applies", "RECORD")],
      qualityRequirements: ["Presumption is recorded rather than worked through", "Clearance is documented before disturbed material is removed"],
      inspectionPoint: true, definitionOfDone: "Hazardous-material findings and the applicable abatement or clearance are recorded, or the area is confirmed out of scope by a recorded assessment.",
    },
    {
      key: "protect", title: "Protect what stays and separate the work area", holdPoint: true, condition: null,
      instructions: "Protect floors, stairs and finishes that stay, protect adjacent structures and openings where the work can affect them, and separate the work area with the containment and dust control this job requires. Record the protection installed before removal starts.",
      evidence: [evidence("protection-photos", "Protection, containment and the separation of the work area", "PHOTO"), evidence("protection-record", "Protection installed and any adjacent structure protected", "RECORD")],
      qualityRequirements: ["Adjacent structures and openings are protected, not assumed safe", "Containment matches what is being removed"],
      inspectionPoint: true, definitionOfDone: "Protection and containment are installed, photographed and recorded before demolition begins.",
    },
    {
      key: "remove", title: "Remove the recorded extent", holdPoint: false, condition: null,
      instructions: "Remove the identified material to the recorded extent, keeping the load-carrying structure as the survey left it. Do not weaken a structure beyond what was planned, and stop for review when the building shows something the survey did not.",
      evidence: [evidence("removal-photos", "The extent actually removed and the structure left behind", "PHOTO"), evidence("removal-record", "What was removed, what changed against the survey, and any stop for review", "RECORD")],
      qualityRequirements: ["Removal stops when the structure differs from the survey", "The remaining structure is photographed, not described from memory"],
      inspectionPoint: false, definitionOfDone: "The recorded extent is removed, the structure that stays is photographed, and every difference from the survey is recorded.",
    },
    {
      key: "debris", title: "Handle and dispose of the debris with records", holdPoint: false, condition: null,
      instructions: "Move debris to the recorded location as it is produced rather than letting it accumulate on the structure, keep openings and walking surfaces clear, and record the containers, trips and facility the material actually went to.",
      evidence: [evidence("disposal-record", "Containers, trips, facility and any special-waste ticket", "RECORD")],
      qualityRequirements: ["Debris does not accumulate on a structure that carries load", "The disposal destination is recorded, not assumed"],
      inspectionPoint: false, definitionOfDone: "Debris is removed as work proceeds and the disposal is recorded with the facility that received it.",
    },
    {
      key: "prep-release", title: "Accept the preparation record and release the next trade", holdPoint: true, condition: null,
      instructions: "The named reviewer checks the survey, the protection, the removal extent, the structural condition left behind and the disposal records, plus any required inspection, then records the release before the next trade starts. A clean-looking room is not the record.",
      evidence: [evidence("prep-release-record", "Named reviewer, evidence reviewed, inspection result and release decision", "REVIEW")],
      qualityRequirements: ["The reviewer has seen the photographs and the structural condition", "The release is written before the next trade starts"],
      inspectionPoint: true, definitionOfDone: "A named reviewer has accepted the survey, protection, removal and disposal records and released the next trade in writing.",
    },
  ],
  identity: { trade: "Demolition", category: "Selective demolition and site preparation", unit: "each" },
  clientDescription: "Careful removal of the agreed portion of the home and protection of everything that stays, including the survey, the protection and the disposal records that show what was removed and how the structure was left.",
  allowances: ["No allowance is implied: the removal extent, protection and haul-away are measured on the job and priced from the current dated supplier or facility quote."],
  costModel: {
    basis: "Priced per job from the measured or counted extent removed, the protection installed and the measured haul-away, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded protection, removal, handling and clean-up hours at documented replacement rates.",
    materials: "Protection boards, films, tape, containment and dust control at the current dated supplier quote.",
    equipment: "Lifts, dust control, temporary shoring and hauling equipment this site actually requires.",
    productivity: "Actual labour hours per measured extent and per container, accumulated across completed demolitions rather than assumed.",
    waste: "Measured volume removed plus the protection materials consumed.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit for containers or access.",
    cleanup: "Site and street clean-up recorded as its own line rather than absorbed silently.",
    disposal: "Measured containers, trips and facility charges for the material actually removed, including any special-waste handling.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed demolitions; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Occupied home and protection requirements", "Access and container placement", "Hazardous-material findings", "Structural conditions found behind the finishes"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The client has approved the scope being removed", "Utilities are disconnected and the disconnection is recorded", "Any required abatement or clearance has been completed"],
    successors: ["Structural and framing", "Rough-in trades", "Inspections"],
    tradeResponsibility: "The recorded competent person directs the demolition, any required engineer or abatement contractor is named per job, and Flipside QC reviews the survey, protection, removal and disposal records before releasing the next trade.",
    expectedDuration: "Recorded per job; container availability and any abatement or inspection usually set the pace rather than the removal itself.",
    crewAssumptions: ["One competent crew with a lead, plus labour for protection and debris handling", "QC review time, and a separate visit when abatement or inspection interrupts the work"],
    selectionRequirements: ["The demolition extent and any finishes being reused confirmed before work", "Protection and containment method confirmed for the finishes that stay"],
    procurementRequirements: ["Protection materials and containers arranged before removal starts", "The disposal facility and any special-waste route confirmed and quoted"],
    permitDependencies: ["Demolition permit, utility disconnection and any abatement clearance recorded before work starts"],
  },
});
