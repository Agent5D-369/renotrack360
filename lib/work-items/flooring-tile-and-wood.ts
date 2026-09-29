import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Flooring: tile over an uncoupling membrane, and refinishing the wood that stays.
 *
 * The tile half is graded against the Schluter-DITRA installation handbook, which is the manufacturer's own
 * instruction set for tiling over a wood substrate - substrate flatness, mortar coverage, movement joints and
 * cure. The wood-refinishing half is governed by the finish manufacturer's instructions for the selected
 * product, which is recorded per job; this template records what the selected product requires rather than
 * inventing a schedule.
 */
export const flooringTileAndWood: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-FLOORING-TILE-AND-WOOD",
  name: "Flooring tile and wood refinishing",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for tiling over a prepared wood floor and for refinishing existing wood flooring. Adoption retains this plan; each job still needs its own substrate assessment, its own selected materials and finishes, and its own installer records.",
  scope: [
    "Preparation and assessment of the substrate, installation of tile over an uncoupling membrane where the job calls for it, and the movement joints, cure time and protection the installation requires; and, where the existing wood floor stays, sanding and finishing it to the recorded finish schedule.",
    "Floor coverings only. Structural repair of the floor, subfloor replacement, and any levelling that requires a structural or engineered repair are scoped separately - and no tile is installed over a substrate that has not been assessed.",
  ],
  exclusions: [
    "Subfloor repair, joist work and any repair of the framing, which must be completed and released before this scope starts.",
    "Waterproofing of a wet area's walls and the shower assembly, which is its own scope with its own pre-cover review.",
  ],
  assumptions: [
    "Assess and record the substrate before ordering material: flatness, soundness, movement and the deflection the membrane manufacturer requires. A floor that has not been assessed is not ready for tile.",
    "Follow the current membrane handbook and the finish manufacturer's instructions for the selected products, and record their editions. Where the substrate fails an assessment, stop and obtain a reviewed repair scope rather than levelling over it.",
    "Flipside QC is named per job. Template adoption is not a substrate assessment or a manufacturer's approval of the assembly.",
  ],
  costInputs: [
    "Measured tile area with the waste the pattern produces, plus the membrane, mortar, grout, sealant and trim actually required by the selected assembly.",
    "The actual tile, membrane, mortar, grout and finish products at the current dated supplier quote, with the finish schedule for the wood.",
    "Measured preparation: floor levelling, patching, plywood or underlayment and any fastener schedule the assessment requires.",
    "Recorded field hours for preparation, installation, finishing and protection at documented replacement rates, plus the sanding and finishing consumables the wood schedule requires. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer performs the work; the substrate assessment and any required repair are recorded before tile is set; Flipside QC reviews the substrate record, the installation photographs and the finish schedule before the floor is handed over or covered. Template adoption is not a substrate assessment or a warranty.",
  source: {
    title: "Schluter-DITRA Installation Handbook (uncoupling membrane for ceramic and stone tile)",
    url: "https://assets.schluter.com/asset/570120892212/document_943vbnqrgt3ol0fc95n9ofe057/DITRA%20Installation%20Handbook.pdf?content-disposition=inline",
    edition: "04/2026 handbook, retrieved copy",
    retrievedAt: "2026-09-29",
    sha256: "f75b0feff7359caaff69cb28f99441a277e098e2c15b712f9cce8bb62a942f09",
    pages: "3-16 (substrate requirements and preparation, mortar and coverage, membrane installation, seams and joints), 20-29 (movement joints, cure times and installation details over wood substrates); consult the full handbook for the selected assembly, and the finish manufacturer's instructions for the wood floor, which are recorded separately per job",
  },
  steps: [
    {
      key: "substrate-assess", title: "Assess and record the substrate before ordering", holdPoint: true, condition: null,
      instructions: "Measure and record flatness, soundness and deflection against the membrane manufacturer's requirements, record the substrate construction and any repair it needs, and record the assessment's author. Do not order tile or membrane until the substrate passes or the repair is scoped.",
      evidence: [evidence("substrate-photos", "The substrate as found, with any damage or movement", "PHOTO"), evidence("substrate-record", "Flatness, soundness, deflection and the repair required", "RECORD")],
      qualityRequirements: ["Flatness and deflection are measured against the published requirement", "A failing substrate is repaired, never tiled over"],
      inspectionPoint: true, definitionOfDone: "The substrate assessment is recorded against the manufacturer's requirements, with any repair scoped before material is ordered.",
    },
    {
      key: "prepare", title: "Prepare and level the substrate", holdPoint: true, condition: null,
      instructions: "Carry out the preparation the assessment recorded - repair, fill, level, fasten or add underlayment - and record what was installed and to what thickness. Photograph the prepared floor before the membrane or finish goes down.",
      evidence: [evidence("prep-photos", "Prepared and levelled substrate before covering", "PHOTO"), evidence("prep-record", "Preparation performed, materials and thicknesses installed", "RECORD")],
      qualityRequirements: ["Preparation follows the recorded assessment", "The prepared surface is photographed before covering"],
      inspectionPoint: true, definitionOfDone: "The substrate is prepared as recorded and photographed before anything covers it.",
    },
    {
      key: "membrane", title: "Install the membrane or underlayment as instructed", holdPoint: true, condition: "Required where the selected assembly uses an uncoupling membrane or underlayment. Otherwise record the selected assembly and its bonding method.",
      instructions: "Install the selected membrane to the handbook's detail for this substrate: the required mortar, coverage, seam treatment and cure. Record the assembly used, the products and the coverage achieved before tile is set.",
      evidence: [evidence("membrane-photos", "Membrane installed, seams treated and coverage visible", "PHOTO"), evidence("membrane-record", "Products, coverage and assembly installed against the handbook detail", "RECORD")],
      qualityRequirements: ["Mortar and coverage match the handbook's requirement for the substrate", "Seams and transitions are recorded, not assumed"],
      inspectionPoint: true, definitionOfDone: "The membrane is installed to the recorded detail with its coverage and seams photographed before tile is set.",
    },
    {
      key: "tile", title: "Install the tile to the layout and the movement requirements", holdPoint: false, condition: null,
      instructions: "Install the tile to the agreed layout, with the joint widths, perimeter and movement joints the assembly requires, keeping cuts and lippage within the recorded tolerance. Record the layout, joints and any deviation.",
      evidence: [evidence("tile-photos", "Layout, joints, perimeter and finished surface", "PHOTO"), evidence("tile-record", "Layout, joint widths, movement joints and grouting", "RECORD")],
      qualityRequirements: ["Movement joints are installed where the assembly requires them", "Lippage and joint widths are within the recorded tolerance"],
      inspectionPoint: false, definitionOfDone: "The tile is installed to the layout with required movement joints, and the result is photographed and recorded.",
    },
    {
      key: "wood-refinish", title: "Sand and finish the wood floor to the recorded schedule", holdPoint: false, condition: "Required where existing wood flooring stays. Otherwise record the disposition.",
      instructions: "Sand to the recorded depth, then apply the selected finish system to the manufacturer's schedule - number of coats, sheen, recoat windows and dry times. Record the products, the schedule and the conditions during application.",
      evidence: [evidence("wood-record", "Finish products, coats, sheen and application conditions", "RECORD"), evidence("wood-photos", "Sanded surface and finished floor", "PHOTO")],
      qualityRequirements: ["The finish schedule follows the selected product's instructions", "Application conditions are recorded, not assumed"],
      inspectionPoint: false, definitionOfDone: "The wood floor is finished to the recorded schedule and the products and conditions are recorded.",
    },
    {
      key: "protect-release", title: "Protect the finished floor, accept the record and release the room", holdPoint: true, condition: null,
      instructions: "Protect the finished floor from the trades that follow, record the protection, and have the named reviewer accept the installation, finish and cure state before the room is handed over or furniture returns.",
      evidence: [evidence("protection-record", "Protection installed and its condition during following work", "RECORD"), evidence("flooring-release", "Named reviewer, acceptance and release decision", "REVIEW")],
      qualityRequirements: ["Protection is recorded before the following trades start", "Release waits for the required cure"],
      inspectionPoint: true, definitionOfDone: "The finished floor is protected and a named reviewer has accepted it and released the room in writing.",
    },
  ],
  identity: { trade: "Flooring", category: "Tile over membrane and wood floor finishing", unit: "Sq. Ft." },
  clientDescription: "Preparation of the floor, tile installed over the selected membrane to the manufacturer's instruction, and existing wood flooring sanded and finished - with the substrate assessment and the finish schedule recorded.",
  allowances: ["No allowance is implied: tile, membrane and finish products are selected per job and priced from the current dated supplier quote, with the waste the chosen pattern produces."],
  costModel: {
    basis: "Priced per job from the measured areas and the selected assembly, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded preparation, membrane, tile, grouting and finishing hours at documented replacement rates.",
    materials: "The selected tile, membrane, mortar, grout, sealant and wood finish at the current dated supplier quote.",
    equipment: "Sanding, cutting, mixing and dust-control equipment this job actually requires.",
    productivity: "Actual installer hours per measured area, accumulated across completed floors rather than assumed.",
    waste: "Measured area plus the waste the selected pattern, tile size and layout produce.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit or a sanding and finishing stage.",
    cleanup: "Protection and cleaning recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of old flooring, underlayment and packaging where the job produces it.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed floors; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Substrate condition found on site", "Pattern and tile size", "Occupied home and dry or cure windows", "Existing wood condition requiring more sanding"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["Any subfloor or framing repair is complete and released", "The substrate has been assessed and any repair scoped", "Tile, membrane and finish selections are confirmed, because they fix the assembly"],
    successors: ["Baseboard and trim", "Fixture set", "Final clean and handover"],
    tradeResponsibility: "The recorded competent installer performs the work; the substrate assessment is recorded per job; Flipside QC reviews the substrate record, the assembly installed and the finish schedule before handover.",
    expectedDuration: "Recorded per job; mortar and finish cure windows, and any sanding stage, usually require the room to be out of use between visits.",
    crewAssumptions: ["One competent flooring installer plus a helper for preparation and setting", "QC review time, and separate visits where cure or finish coats require them"],
    selectionRequirements: ["Tile, pattern, grout and trim confirmed before ordering", "Wood finish system, sheen and number of coats confirmed before sanding"],
    procurementRequirements: ["Tile and membrane on site before preparation starts", "Finish products on site and conditioned as the manufacturer requires"],
    permitDependencies: ["Any requirement applicable to floor replacement or to a wet-area assembly recorded before work"],
  },
});
