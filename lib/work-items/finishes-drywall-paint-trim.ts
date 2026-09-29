import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Finishes: drywall, paint and trim.
 *
 * Graded against a gypsum panel manufacturer's installation and finishing guide - fastening and screw
 * spacing, joint treatment, corner bead and the finishing sequence. The paint and trim products follow their
 * own manufacturers' instructions, which are recorded per job, and the finish level the client was promised
 * is recorded before the work starts rather than argued about at the end.
 */
export const finishesDrywallPaintTrim: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-FINISHES-DRYWALL-PAINT-TRIM",
  name: "Finishes drywall paint and trim",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for hanging and finishing gypsum panels, painting, and installing trim and hardware. Adoption retains this plan; each job still needs its own panel selection, its own finish level agreed with the client, and its own installer records.",
  scope: [
    "Installation of the gypsum panels to the recorded fastening schedule, treatment of joints and corners, the agreed finish level and its verification under light, priming and painting to the selected products' schedules, and installation of the trim, doors and hardware the job provides.",
    "The finished surfaces only. Insulation, vapour control, sound control and any substrate repair are separate scopes, and the trades whose work is inside the wall must be inspected and released before the panels close it.",
  ],
  exclusions: [
    "Insulation, vapour barriers and air sealing, and any repair of the framing or substrate behind the panels.",
    "Specialty finishes, wall coverings, and the trim carpentry that a cabinet or stair package supplies under its own scope.",
  ],
  assumptions: [
    "Confirm what is inside the wall is inspected and released before it is covered; a panel that hides unapproved work is not a finish.",
    "Follow the selected panel and finish manufacturers' current instructions, and record the finish level agreed with the client. Where the substrate will not carry the agreed finish level without repair, stop and obtain a reviewed change.",
    "Flipside QC is named per job. Template adoption is not a client's acceptance of a finish level or a manufacturer's warranty.",
  ],
  costInputs: [
    "Measured panel area, ceiling height and the number of corners and openings, because the finishing labour scales with joints and corners rather than with area alone.",
    "Measured trim, door and hardware counts, and the panel, compound, tape, bead, primer and paint quantities the recorded finish level requires.",
    "The actual panels, compounds, beads, primers, paints and trim at the current dated supplier quote, including the sheen and finish system selected.",
    "Recorded field hours for hanging, finishing, sanding, priming, painting and trim at documented replacement rates, plus protection and the clean-up the finish level requires. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installers hang, finish and paint; the finish level is agreed with the client before work and verified under light before acceptance; Flipside QC reviews the substrate release, the fastening and joint records and the finish verification before the room is handed over.",
  source: {
    title: "USG Sheetrock Brand Installation and Finishing Guide (J371)",
    url: "https://www.usg.com/content/dam/USG_Marketing_Communications/united_states/product_promotional_materials/finished_assets/sheetrock-gypsum-panels-installation-guide-en-J371.pdf",
    edition: "USG J371 installation and finishing guide, retrieved copy",
    retrievedAt: "2026-09-29",
    sha256: "05fd83321ca540f21becd75968992d0580278747743139bea73ab8600d519688",
    pages: "2-8 (panel selection and handling, fastening and screw spacing, joints, corner bead and control joints), 9-13 (joint compound, taping, finishing coats and sanding); the paint and trim products follow their own manufacturers' instructions, which are recorded per job",
  },
  steps: [
    {
      key: "substrate-release", title: "Confirm the wall's contents are inspected and released", holdPoint: true, condition: null,
      instructions: "Before hanging panels, record that the work inside the wall - framing, insulation, electrical, plumbing and any blocking - has been inspected or accepted as this job requires, and photograph the open wall. Nothing is covered that has not been released.",
      evidence: [evidence("open-wall-photos", "Open wall with the work inside it before covering", "PHOTO"), evidence("release-record", "Inspection or acceptance of the work inside the wall", "RECORD")],
      qualityRequirements: ["Every covered cavity is photographed before it is closed", "No panel covers work that has not been released"],
      inspectionPoint: true, definitionOfDone: "The contents of every wall are photographed and released before the panels close them.",
    },
    {
      key: "hang", title: "Hang the panels to the recorded fastening schedule", holdPoint: false, condition: null,
      instructions: "Install the selected panels to the orientation, thickness and fastening the guide requires, with the screw spacing and edge distances it states, and keep the joints and openings where the finishing can treat them. Record the panel type and fastening used.",
      evidence: [evidence("hang-photos", "Panels installed, joints and fastening before finishing", "PHOTO"), evidence("hang-record", "Panel type, thickness, orientation and fastening schedule used", "RECORD")],
      qualityRequirements: ["Screw spacing and edge distance follow the guide", "Panels are installed to suit the agreed finish level"],
      inspectionPoint: false, definitionOfDone: "The panels are hung to the recorded schedule and photographed before finishing starts.",
    },
    {
      key: "finish-joints", title: "Treat the joints and corners to the agreed finish level", holdPoint: true, condition: null,
      instructions: "Tape and coat the joints, corners and fasteners to the agreed finish level, using the compound sequence the guide describes, and let each coat dry as the product requires. Record the finish level applied and the number of coats.",
      evidence: [evidence("joint-photos", "Joint treatment and corner bead before sanding", "PHOTO"), evidence("joint-record", "Finish level, compound used and coats applied", "RECORD")],
      qualityRequirements: ["The recorded finish level matches what the client was promised", "Coats are applied in the sequence the guide requires"],
      inspectionPoint: true, definitionOfDone: "Joints and corners are treated to the recorded finish level, and the level and coats are recorded.",
    },
    {
      key: "verify-under-light", title: "Verify the finish under light before priming", holdPoint: true, condition: null,
      instructions: "Inspect the surface under the light the finish level requires, mark and correct every defect, and record the verification with what was corrected. A surface that has not been checked under light is not ready for primer.",
      evidence: [evidence("verify-photos", "The surface under the inspection light, with defects marked", "PHOTO"), evidence("verify-record", "Verification performed, defects found and corrections made", "RECORD")],
      qualityRequirements: ["Verification happens under the required light, not in daylight only", "Corrections are recorded before priming"],
      inspectionPoint: true, definitionOfDone: "The surface is verified under the required light and every defect is corrected and recorded before priming.",
    },
    {
      key: "prime-and-paint", title: "Prime and paint to the selected products' schedules", holdPoint: false, condition: null,
      instructions: "Prime and paint to the recorded products' schedules - coats, sheen, recoat windows and conditions - protecting adjacent surfaces and keeping a wet-edge and cut-line standard the client will see. Record products, sheen and coats applied.",
      evidence: [evidence("paint-record", "Products, sheen, coats and application conditions", "RECORD"), evidence("paint-photos", "Finished surfaces and protected edges", "PHOTO")],
      qualityRequirements: ["The product schedule is followed, including recoat windows", "Protection is installed before painting and recorded"],
      inspectionPoint: false, definitionOfDone: "Priming and painting follow the recorded schedules, and the products, sheen and coats are recorded.",
    },
    {
      key: "trim-and-release", title: "Install the trim and hardware, then accept the finishes", holdPoint: true, condition: null,
      instructions: "Install the casing, base, doors and hardware the job provides, adjust the doors and drawers of any millwork that shares the scope, and touch up the finish. Then have the named reviewer walk the room under light and record the acceptance and any open item.",
      evidence: [evidence("trim-photos", "Installed trim, doors and hardware after touch-up", "PHOTO"), evidence("finish-release-record", "Named reviewer walk, acceptance and any open item", "REVIEW")],
      qualityRequirements: ["The walk happens under the required light", "Open items are recorded rather than left verbal"],
      inspectionPoint: true, definitionOfDone: "Trim and hardware are installed, the room is walked under light, and the acceptance and any open item are recorded.",
    },
  ],
  identity: { trade: "Finishes", category: "Gypsum board, paint and trim", unit: "Sq. Ft." },
  clientDescription: "Hanging and finishing the wall surfaces to an agreed finish level, painting them to the selected products' schedules, and installing the trim, doors and hardware - with the finish level verified under light before acceptance.",
  allowances: ["No allowance is implied: panels, compounds, primers, paints and trim are confirmed per job and priced from the current dated supplier quote."],
  costModel: {
    basis: "Priced per job from the measured panel area, corners and openings, plus the trim and door counts and recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded hanging, finishing, sanding, priming, painting and trim hours at documented replacement rates.",
    materials: "The panels, compounds, tape, bead, primer, paint and trim at the current dated supplier quote with the selected finish system.",
    equipment: "Sanding, spraying, lighting and lifting equipment this job actually requires.",
    productivity: "Actual installer hours per measured area and per corner, accumulated across completed rooms rather than assumed.",
    waste: "Measured material plus the offcuts, board cut-outs and paint the layout and finish level produce.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate finishing or painting stage.",
    cleanup: "Protection, masking and final clean-up recorded as their own lines rather than absorbed silently.",
    disposal: "Removal and disposal of offcuts, packaging and any removed trim or board.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed work; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Agreed finish level", "Ceiling height and corners", "Occupied home and masking", "Substrate conditions that need repair"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The trades inside the walls are inspected and released", "The client has agreed the finish level and the colour schedule", "Trim, door and hardware selections are confirmed before ordering"],
    successors: ["Flooring protection and installation", "Fixture set", "Final clean and handover"],
    tradeResponsibility: "The recorded installers hang, finish and paint; the finish level is agreed with the client before work; Flipside QC reviews the substrate release, the joint and finishing records and the walk under light before acceptance.",
    expectedDuration: "Recorded per job; drying and recoat windows between finishing and painting stages usually set the sequence rather than the labour.",
    crewAssumptions: ["One competent finishing crew and one painter, or the same crew across stages", "QC review time, and separate visits where coats must dry"],
    selectionRequirements: ["Panel type and thickness confirmed for the application", "Paint products, sheen and colour schedule confirmed before priming"],
    procurementRequirements: ["Panels and compounds on site before hanging starts", "Trim and hardware on site before the finishing stage completes"],
    permitDependencies: ["Any required inspection of the work the panels will cover recorded before hanging"],
  },
});
