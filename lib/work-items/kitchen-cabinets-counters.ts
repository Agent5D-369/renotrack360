import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Kitchen cabinets and counters.
 *
 * Graded against a cabinet manufacturer's own installation, care and cleaning guide, because cabinet
 * installation is governed by the product's instructions and the millwork standard rather than by a freely
 * available national code. The countertop template follows the fabricator's measurements, which is why the
 * template is installed and the countertop is templated from it rather than the other way round.
 */
export const kitchenCabinetsCounters: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-KITCHEN-CABINETS-COUNTERS",
  name: "Kitchen cabinets and counters",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for setting kitchen cabinetry and having counters templated and installed to it. Adoption retains this plan; each job still needs its own layout, its own appliance and counter selections, and its own installer and fabricator records.",
  scope: [
    "Setting the base, wall and tall cabinetry to the agreed layout - level, plumb, shimmed and fastened to the structure and to each other, with the fillers, panels and trim the layout requires - then templating and installing the countertop and setting the appliances the layout provides for.",
    "Cabinet and counter installation only. Appliance supply connections, plumbing, electrical and gas work are scoped by their own trades; so are wall and floor finishes behind and around the millwork.",
  ],
  exclusions: [
    "Appliance, plumbing, electrical and gas connections, and any change to the layout after the cabinets are ordered.",
    "Countertop fabrication itself, which is the fabricator's scope, and any structural work needed to support the millwork.",
  ],
  assumptions: [
    "Confirm the layout against the measured room and the appliance selections before ordering; cabinets are made to the order, not to the room as found.",
    "Follow the cabinet manufacturer's current instructions for fastening, shimming and protecting the product, and verify the countertop fabricator's template requirements before the cabinets are set. Where the room differs from the plan, stop and obtain a reviewed change.",
    "Flipside QC is named per job. Template adoption is not a manufacturer's warranty approval or a layout the client has agreed.",
  ],
  costInputs: [
    "The confirmed layout and cabinet schedule, because the number and sizes of boxes, panels and fillers are what the price rests on.",
    "The actual cabinetry, fillers, panels, trim, fasteners and countertop material at the current dated supplier and fabricator quote.",
    "Measured countertop area, edge profile, cut-outs and any seam the fabricator records, plus the template visit and the installation visit.",
    "Recorded field hours for setting, shimming, fastening, template coordination and trim at documented replacement rates, plus delivery, hoisting and disposal. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer sets the cabinetry and the fabricator templates and installs the countertop under their own record; Flipside QC reviews the layout as installed, the level and fastening record, the template and the appliance openings before the countertop is ordered and before the client sees it. Template adoption is not a fabricator's template or a manufacturer's approval.",
  source: {
    title: "Cabinetry Installation, Care and Cleaning (KraftMaid care and installation guide)",
    url: "https://kraftmaid.s3.amazonaws.com/ProductInfo/2020/KM+CareGuide+0220+LoRes+Single+Pages.pdf",
    edition: "KraftMaid cabinetry installation, care and cleaning guide, retrieved copy",
    retrievedAt: "2026-09-29",
    sha256: "4bad7d59f21ee7a081ad64aba3b4df471cf4c55959faef29538b248dc6147d4c",
    pages: "6-10 (installation: anchoring to the structure, shimming and levelling, fastening cabinets together, and countertop and appliance provisions); 19-23 (care, cleaning and adjustment after installation); confirm the current guide for the selected cabinet line before each job",
  },
  steps: [
    {
      key: "layout-check", title: "Verify the layout against the room and the appliances", holdPoint: true, condition: null,
      instructions: "Measure the room and compare it with the agreed layout before anything is ordered or set. Record the appliance models and their required openings and clearances, the cabinet schedule, and every difference between the plan and the room with its disposition.",
      evidence: [evidence("layout-photos", "Room dimensions, appliance locations and existing conditions", "PHOTO"), evidence("layout-record", "Measured room against the layout, appliance requirements and any change", "RECORD")],
      qualityRequirements: ["Appliance openings and clearances come from the actual models", "Differences from the plan are resolved before ordering"],
      inspectionPoint: true, definitionOfDone: "The layout is verified against the measured room and the selected appliances, with every difference recorded and resolved before ordering.",
    },
    {
      key: "substrate-ready", title: "Confirm the room is ready to receive the cabinets", holdPoint: true, condition: null,
      instructions: "Confirm and record that the walls, floor and utilities are ready for the millwork - floor level enough for the cabinet line, walls straight and sound enough to fasten to, and rough-in locations matching the layout. Record anything that will need a filler, scribe or repair.",
      evidence: [evidence("ready-record", "Floor and wall condition, level and fastening points, and rough-in locations", "RECORD")],
      qualityRequirements: ["Fastening points are identified, not assumed behind the finish", "Level and straightness are measured"],
      inspectionPoint: true, definitionOfDone: "The room's readiness - level, fastening and rough-in locations - is measured and recorded before cabinets are delivered.",
    },
    {
      key: "set-cabinets", title: "Set, level and fasten the cabinetry", holdPoint: false, condition: null,
      instructions: "Set the base cabinets level and plumb, shim to the structure, fasten them to the wall and to each other as the manufacturer's instructions require, then set and align the wall and tall units. Record the fastening used and photograph the run in place before the countertop is templated.",
      evidence: [evidence("cabinet-photos", "The run in place, shimmed and fastened, before template", "PHOTO"), evidence("cabinet-record", "Fastening method, shims, fillers and any deviation from the layout", "RECORD")],
      qualityRequirements: ["Cabinets are fastened to the structure, not only to each other", "The run is level, plumb and photographed before the template"],
      inspectionPoint: false, definitionOfDone: "The cabinetry is set level, plumb and fastened as the instructions require, and photographed before anything is templated.",
    },
    {
      key: "template", title: "Template the countertop from the installed cabinets", holdPoint: true, condition: null,
      instructions: "Have the fabricator template from the cabinets as installed, and record the template, the seams, the edge profile, the cut-outs and the sink and appliance provisions. Confirm the appliance openings and clearances against the actual models before the countertop is cut.",
      evidence: [evidence("template-record", "Template, seams, edge profile, cut-outs and appliance provisions", "RECORD"), evidence("countertop-review", "Named reviewer acceptance of the template before fabrication", "REVIEW")],
      qualityRequirements: ["The template comes from the cabinets as installed", "Cut-outs are confirmed against the actual appliances"],
      inspectionPoint: true, definitionOfDone: "The countertop template, seams and cut-outs are recorded and accepted from the installed cabinets before fabrication.",
    },
    {
      key: "countertop-and-trim", title: "Install the countertop and finish the millwork", holdPoint: false, condition: null,
      instructions: "Set the countertop on its seams and fastenings as the fabricator requires, install the end panels, fillers, scribes and trim, and adjust the doors and drawers so they align and close. Record the installation and the adjustments.",
      evidence: [evidence("counter-photos", "Countertop seams, edges, trim and adjusted fronts", "PHOTO"), evidence("trim-record", "Seams, fastening, trim installed and door and drawer adjustment", "RECORD")],
      qualityRequirements: ["Seams and fastening follow the fabricator's requirement", "Doors and drawers are adjusted, not left to the client"],
      inspectionPoint: false, definitionOfDone: "The countertop and trim are installed as specified, and the fronts are adjusted and photographed.",
    },
    {
      key: "kitchen-release", title: "Accept the millwork and hand over the care record", holdPoint: true, condition: null,
      instructions: "The named reviewer checks the layout as installed, the fastening, the countertop and the adjustments against the order, records the release, and hands the client the manufacturer's care and cleaning information with the record of any finish or adjustment still open.",
      evidence: [evidence("kitchen-release-record", "Named reviewer, acceptance against the order and the release decision", "REVIEW"), evidence("care-handover", "Care information handed over and any open item", "RECORD")],
      qualityRequirements: ["Acceptance is against the ordered layout, not a general impression", "The client receives the care information"],
      inspectionPoint: true, definitionOfDone: "A named reviewer has accepted the installed millwork against the order and the client holds the care information.",
    },
  ],
  identity: { trade: "Millwork", category: "Kitchen cabinetry and countertops", unit: "each" },
  clientDescription: "Setting the kitchen cabinetry to the agreed layout, templating and installing the countertop to it, and finishing and adjusting the millwork, with the record that shows the layout was verified against the room and the appliances.",
  allowances: ["No allowance is implied: cabinetry, fillers, panels, trim and countertop material are confirmed from the layout and priced from the current dated supplier and fabricator quotes."],
  costModel: {
    basis: "Priced per job from the confirmed cabinet schedule and the measured countertop, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded setting, shimming, fastening, trim and adjustment hours at documented replacement rates, plus template coordination time.",
    materials: "The cabinetry, fillers, panels, trim, fasteners and countertop at the current dated supplier and fabricator quotes.",
    equipment: "Hoisting, moving and levelling equipment this job actually requires.",
    productivity: "Actual installer hours per cabinet run and per countertop area, accumulated across completed kitchens rather than assumed.",
    waste: "Measured material plus the fillers, scribes and offcuts the room's condition requires.",
    mobilization: "Delivery, hoisting and the separate template and installation visits recorded as their own lines.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of the old cabinetry and any packaging the job has to remove.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed kitchens; until then the estimate rests on the confirmed layout above.",
    complexityModifiers: ["Room out of square or floor out of level", "Occupied home and appliance coordination", "Countertop seams and cut-out complexity", "Access for delivery and hoisting"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The layout, appliances and finishes are selected and the room is ready", "Electrical and plumbing rough-in locations are confirmed against the layout", "Flooring decisions are settled so cabinet height and toe space are known"],
    successors: ["Countertop fabrication and installation", "Appliance and fixture connections", "Backsplash, paint and final clean"],
    tradeResponsibility: "The recorded installer sets the cabinetry and the fabricator templates and installs the countertop under their own record; Flipside QC reviews the layout, fastening, template and adjustments before the client sees the finished kitchen.",
    expectedDuration: "Recorded per job; the countertop template and fabrication lead time usually sets the gap between setting cabinets and finishing the kitchen.",
    crewAssumptions: ["One competent millwork installer plus a helper for setting and hoisting", "QC review time, and a separate visit for the countertop installation"],
    selectionRequirements: ["Cabinet line, finish, door style and hardware confirmed before ordering", "Countertop material, edge and sink selection confirmed before template"],
    procurementRequirements: ["Cabinetry delivered and inspected before the installation visit", "Countertop template and fabrication lead time booked before the cabinets are set"],
    permitDependencies: ["Any permit or inspection applicable to the appliance or utility connections recorded before those connections are made"],
  },
});
