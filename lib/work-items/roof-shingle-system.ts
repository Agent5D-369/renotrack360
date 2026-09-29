import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Roof: a shingle system installed to the manufacturer's own instructions.
 *
 * Graded against the shingle manufacturer's installation instructions that ship with the product - deck
 * requirements, underlayment and ice barrier, starter course, fastening, valleys, ridges and flashing. The
 * fall-protection requirements for working at height are OSHA's and are recorded per job alongside.
 */
export const roofShingleSystem: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-ROOF-SHINGLE-SYSTEM",
  name: "Roof shingle system",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for replacing an asphalt shingle roof system. Adoption retains this plan; each job still needs its own deck inspection, its own selected products and its own installer, inspection and manufacturer warranty records.",
  scope: [
    "Removal of the existing covering to the recorded extent, inspection and repair of the deck that is exposed, and installation of the underlayment, ice barrier where required, starter course, field shingles, ridge, valleys and flashing to the manufacturer's instructions - with the photographs and records the warranty and the client depend on.",
    "The roof covering and the deck repair it exposes only. Structural roof repair, changing the roof's shape, gutters and any exterior work below the roofline are scoped separately.",
  ],
  exclusions: [
    "Structural repair of rafters, trusses or sheathing beyond replacing damaged decking to the same thickness and span.",
    "Gutters, downspouts, siding and any interior repair caused by a leak, which are their own scopes.",
  ],
  assumptions: [
    "Inspect and record the deck before covering it; a shingle system is only as good as the deck beneath it and the manufacturer's instructions assume a sound one.",
    "Follow the selected product's current installation instructions and the applicable building code, and record their editions. Where the deck or the roof geometry does not suit the selected system, stop and obtain a reviewed change.",
    "Flipside QC is named per job, and the fall-protection method for the crew is recorded before anyone is on the roof. Template adoption is not a manufacturer's warranty or a code approval.",
  ],
  costInputs: [
    "Measured roof area by slope and plane, plus the ridge, hip, valley and penetration lengths the flashing and ridge material are priced from.",
    "The actual shingles, underlayment, ice barrier, starter, ridge, fasteners and flashing at the current dated supplier quote, including any warranty-required accessory.",
    "Measured deck repair: sheathing area replaced and the fastening it requires, priced from what the tear-off actually exposes rather than from an allowance.",
    "Recorded field hours for tear-off, deck repair, underlayment and installation at documented replacement rates, plus the disposal of the removed covering, any lift or dumpster, and permit fees. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer performs the work; the manufacturer's instructions govern the system and are retained with the job; Flipside QC reviews the deck record, the underlayment and flashing photographs and any required inspection before the roof is closed out and the client is told it is complete.",
  source: {
    title: "Duration Premium Shingles Installation Instructions (asphalt shingle roof system)",
    url: "https://pdf.lowes.com/installationguides/047563009033_install.pdf",
    edition: "shingle manufacturer installation instructions, retrieved copy",
    retrievedAt: "2026-09-29",
    sha256: "7a595803e801bf36808a0d6e358a916bf84934de44b92327549434861c946dae",
    pages: "2-7 (deck requirements, fastener selection and placement, ice barrier and underlayment, starter course, eave and rake detail, valleys, ridge and hip, and flashing); the retrieved copy is the instructions distributed with the product, and the current instructions for the selected shingle should be confirmed before each job",
  },
  steps: [
    {
      key: "deck-inspection", title: "Inspect and record the deck before covering it", holdPoint: true, condition: null,
      instructions: "After tear-off, inspect and record the deck: its thickness and span rating, its fastening, any soft or delaminated sheathing, and the condition of the framing where it is visible. Record the repair required and photograph the deck as found and as repaired.",
      evidence: [evidence("deck-photos", "Deck as found and the repair in place", "PHOTO"), evidence("deck-record", "Deck condition, repair performed and fastening installed", "RECORD")],
      qualityRequirements: ["Deck thickness and span rating are recorded against what the shingle instructions require", "Damaged sheathing is replaced, not covered"],
      inspectionPoint: true, definitionOfDone: "The deck condition and any repair are recorded and photographed before anything covers it.",
    },
    {
      key: "underlayment", title: "Install the ice barrier and underlayment as instructed", holdPoint: true, condition: null,
      instructions: "Install the ice barrier where the code or the instructions require it and the underlayment over the deck to the manufacturer's overlap and fastening requirements, in the sequence the instructions give. Record the products used and photograph the completed layer.",
      evidence: [evidence("underlayment-photos", "Ice barrier and underlayment installed, with overlaps visible", "PHOTO"), evidence("underlayment-record", "Products, overlaps, fastening and sequence followed", "RECORD")],
      qualityRequirements: ["Ice barrier extent matches the code or instruction requirement", "Overlaps and fastening follow the instructions"],
      inspectionPoint: true, definitionOfDone: "Ice barrier and underlayment are installed to the recorded requirement and photographed before shingles go down.",
    },
    {
      key: "flashings", title: "Complete the flashing and valleys before the field", holdPoint: true, condition: null,
      instructions: "Install the valley treatment, step and apron flashing, penetration flashing and any pan or cricket the roof geometry requires, to the instruction's detail. Record what was installed at each penetration and photograph it before the field covers it.",
      evidence: [evidence("flashing-photos", "Every penetration and valley flashing before the field", "PHOTO"), evidence("flashing-record", "Flashing installed at each location and any deviation from the detail", "RECORD")],
      qualityRequirements: ["Every penetration has a recorded flashing detail", "Valleys are installed in the order the instructions require"],
      inspectionPoint: true, definitionOfDone: "Flashing and valleys are installed to the required detail and photographed before the field shingles cover them.",
    },
    {
      key: "field-and-ridge", title: "Install the starter, field and ridge to the fastening schedule", holdPoint: false, condition: null,
      instructions: "Install the starter course, the field shingles and the ridge and hip material to the alignment, exposure and fastening the instructions state, including the nail placement and the number of fasteners per shingle. Record the fasteners actually used.",
      evidence: [evidence("field-photos", "Starter, field, ridge and hip as installed", "PHOTO"), evidence("field-record", "Fastener type, placement and count, and the exposure used", "RECORD")],
      qualityRequirements: ["Fasteners match the instructions for the deck and the product", "Ridge and hip material is installed as specified"],
      inspectionPoint: false, definitionOfDone: "Starter, field and ridge are installed to the recorded alignment and fastening, with the fasteners used recorded.",
    },
    {
      key: "roof-inspection", title: "Close the inspection and record the warranty evidence", holdPoint: true, condition: "Required where the jurisdiction or the manufacturer's warranty requires an inspection or a retained record. Otherwise record the disposition.",
      instructions: "Request and record any required inspection, and assemble the evidence the manufacturer's warranty requires - products used, photographs of the installed system, and the installer's details. Record the result and any correction.",
      evidence: [evidence("roof-inspection-record", "Inspection result, corrections and warranty evidence assembled", "RECORD")],
      qualityRequirements: ["The inspection result is recorded, not assumed", "Warranty evidence is assembled while the work is fresh"],
      inspectionPoint: true, definitionOfDone: "Any required inspection is recorded, and the warranty evidence is assembled and retained with the job.",
    },
    {
      key: "roof-release", title: "Accept the roof record and tell the client it is complete", holdPoint: true, condition: null,
      instructions: "The named reviewer checks the deck repair, the underlayment, the flashing and the field records, confirms no debris or fasteners are left where the client can find them, and records the release before the client is told the roof is finished.",
      evidence: [evidence("roof-release-record", "Named reviewer, evidence reviewed, magnet sweep and release decision", "REVIEW")],
      qualityRequirements: ["A magnet sweep for fasteners is recorded", "Completion is stated only after the record is accepted"],
      inspectionPoint: true, definitionOfDone: "A named reviewer has accepted the roof record, the site is swept for fasteners, and the client is told it is complete only then.",
    },
  ],
  identity: { trade: "Roofing", category: "Asphalt shingle roof system", unit: "Sq. Ft." },
  clientDescription: "Replacement of the roof covering with the selected shingle system, including the deck inspection and repair, the underlayment and flashing, and the records the warranty and the client depend on.",
  allowances: ["No allowance is implied: shingles, underlayment, ice barrier, flashing and deck repair are measured and priced from the current dated supplier quote and from what the tear-off actually exposes."],
  costModel: {
    basis: "Priced per job from the measured roof area, the linear features and the deck repair actually required, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded tear-off, deck repair, underlayment, flashing and installation hours at documented replacement rates.",
    materials: "The selected shingles, underlayment, ice barrier, starter, ridge, fasteners and flashing at the current dated supplier quote.",
    equipment: "Lifts, hoisting, dumpsters and fall-protection equipment this job actually requires.",
    productivity: "Actual installer hours per measured roof square, accumulated across completed roofs rather than assumed.",
    waste: "Measured area plus the waste the roof's geometry and cut lines produce.",
    mobilization: "Mobilization, access setup and the separate visits a weather-interrupted roof needs.",
    cleanup: "Daily and final site clean-up, including the fastener sweep, recorded as its own lines.",
    disposal: "Measured disposal of the removed covering and the decking replaced.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed roofs; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Roof height, pitch and access", "Deck condition found on tear-off", "Valleys, dormers and penetrations", "Weather windows and occupied home"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The roof system and shingle selection are confirmed", "Access, fall protection and any permit are arranged", "The client is told what a weather interruption means for the house's watertightness"],
    successors: ["Gutters and exterior work", "Interior repair of any previous leak", "Final clean and handover"],
    tradeResponsibility: "The recorded competent installer performs the work; the manufacturer's instructions govern the system; Flipside QC reviews the deck, underlayment, flashing and field records and confirms the site is clean before the client is told the roof is complete.",
    expectedDuration: "Recorded per job; the weather and the deck repair exposed on tear-off usually set the actual duration.",
    crewAssumptions: ["One competent roofing crew, sized to the roof's area and access, plus a ground helper for materials and clean-up", "QC review time, and a return visit where weather interrupts the work"],
    selectionRequirements: ["Shingle line, colour and warranty class confirmed before ordering", "Ridge, valley and flashing details confirmed for the roof's geometry"],
    procurementRequirements: ["Shingles and underlayment on site before tear-off, so the roof is not left open waiting for material", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Roofing permit and any required inspection recorded before work, including the deck inspection where the jurisdiction requires one"],
  },
});
