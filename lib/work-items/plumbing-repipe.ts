import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Plumbing: replacing the potable water distribution in one house with PEX.
 *
 * Graded against the Plastics Pipe Institute's PEX Plumbing Design and Installation Guide, which is
 * written for this exact trade and names the installation standards and the pressure test. Nothing
 * about the price is assumed: every cost field says what to measure on the job.
 */
export const plumbingPexRepipe: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-REPIPE-PEX",
  // Named in the estimate's own vocabulary: "Plumbing" and "repipe" are the words the accepted
  // contract line uses, so the plan can recognise this definition instead of leaving the line blocked.
  name: "Plumbing repipe",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for replacing a home's potable water distribution with a PEX system, including the recorded pressure test and disinfection. Adoption retains this plan; each job still needs its own design, selected system, competent installer and inspection records.",
  scope: [
    "Replacement of the potable hot and cold water distribution with a selected PEX system, from the source connection through the fixture connections, including the design of the layout, the supports and protection, the pressure test of the completed system, and the disinfection the authority having jurisdiction requires.",
    "The water distribution only. Drain, waste and vent piping, fixture replacement, water-heater replacement, and the wall or floor openings needed to run the new lines are scoped separately unless the job records otherwise.",
  ],
  exclusions: [
    "Drain, waste and vent work, gas piping, fixture removal or replacement, and any repair of the damage the old piping caused.",
    "Fire-suppression piping, hydronic heating and any application outside the selected system's approved ratings.",
  ],
  assumptions: [
    "Design the layout and count the fixtures before buying material; the design is not whatever the last house used.",
    "Install the selected manufacturer's system, with that manufacturer's fittings and tools. Verify the current instructions, the applicable code and the inspection requirements before work. Stop and obtain a reviewed variation when the system, the route or the fittings do not fit what is found.",
    "Rick is accountable for Flipside QC. Record the competent installer, the licence the jurisdiction requires, and whether the local code requires the disinfection of a new or repaired potable system.",
  ],
  costInputs: [
    "Fixture count and the designed layout, because the number of runs, fittings and manifolds is what the price rests on.",
    "Measured tubing runs by size, the fittings and manifolds the layout requires, insulation and supports, and the sleeves and protection through framing and plates.",
    "The current dated supplier quote for the selected tubing, fittings, manifolds, valves and tools, including any rental or consumable tooling the selected joining method needs.",
    "Recorded field hours for opening, routing, joining, supporting, testing and closing at documented replacement rates, plus the water, test equipment and any inspection or disinfection cost. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer performs the repipe; where the jurisdiction requires a licensed plumber or a permitted inspection, both are named per job. Flipside QC reviews the layout as installed, the pressure-test record and the disinfection record, and releases the walls to be closed. Template adoption is not a code inspection, a pressure test or permission to close a wall over untested work.",
  source: {
    title: "PEX Plumbing Design and Installation Guide, Third Edition - Chapter 9, Installation of PEX Plumbing Systems",
    url: "https://plasticpipe.org/common/Uploaded%20files/Technical/PEX%20Plumbing%20Design%20Installation%20Guide%20Third%20Edition_Ch9.pdf",
    edition: "Third Edition, April 2026 (Plastics Pipe Institute and Plastic Pipe and Fittings Association; prepared by Home Innovation Research Labs)",
    retrievedAt: "2026-09-29",
    sha256: "8ba41ceed09a5986631e7334c238c803bdc696b243b672f19592c02692a8f95a",
    pages: "5 (handling and storage DOs and DO NOTs: fittings kept in their packaging and away from oils, grease and corrosive atmospheres, and tubing with gouges, cuts, kinks or chemical attack rejected rather than installed); 27 (pressure testing and inspection of the completed system: potable water only, test pressure at least the expected working pressure but not less than 50 psi and not greater than 160 psi at 73 F or as the tubing manufacturer recommends, never allowed to freeze, and disinfection of a new or repaired potable system where the authority having jurisdiction requires it); the joining methods this guide recognises are listed in Chapter 3, page 6 (IAPMO IS-31: cold-expansion, crimp, press, push-fit and mechanical compression fittings); consult the full guide and the selected system's instructions",
  },
  steps: [
    {
      key: "design-layout", title: "Design the layout and confirm the system on the record", holdPoint: true, condition: null,
      instructions: "Count the fixtures, decide the layout (manifold or trunk and branch), size the runs, and record the selected tubing and fitting system with the manufacturer's instructions that apply. Record the route through the framing, where sleeves and protection are needed, and the pressure-test method and values this job will use.",
      evidence: [evidence("layout-record", "Fixture count, route, sizes, selected system and its instructions", "RECORD"), evidence("layout-review", "Named reviewer acceptance of the design before material is ordered", "REVIEW")],
      qualityRequirements: ["The layout is designed for this house's fixtures, not copied from the last job", "The selected system's joining method and ratings are recorded before ordering"],
      inspectionPoint: true, definitionOfDone: "The layout, the selected system and the test method are recorded, and a named reviewer has accepted the design before material is ordered.",
    },
    {
      key: "standards-and-approval", title: "Record the standards and the authority's requirements", holdPoint: true, condition: null,
      instructions: "Record which standards the selected system holds - the joining methods the guide recognises (IAPMO IS-31) and the drinking-water standards for potable components - and what the local authority requires for this job: permit, inspection, and disinfection of a new or repaired potable system. Confirm the local code permits the selected system and route.",
      evidence: [evidence("standards-record", "Standards the selected system holds, with the manufacturer's literature", "RECORD"), evidence("authority-record", "Permit, inspection sequence and any disinfection requirement", "RECORD")],
      qualityRequirements: ["The joining method is one the installation standard recognises", "The disinfection and inspection requirements are the local authority's, not assumed"],
      inspectionPoint: true, definitionOfDone: "The system's standards, the permit and inspection sequence and any disinfection requirement are recorded before work starts.",
    },
    {
      key: "protect-and-stage", title: "Store, handle and stage material without damage", holdPoint: false, condition: null,
      instructions: "Keep fittings in their packaging, free of oils, grease, solder flux and corrosive atmospheres. Inspect tubing before it is installed and reject anything gouged, cut, cracked, abraded, crushed, kinked or showing chemical attack. Cap or protect open ends so the system stays clean while the house is open.",
      evidence: [evidence("material-record", "Material received, its packaging condition and any rejected tubing", "RECORD"), evidence("staging-photo", "Stored material and protected open ends", "PHOTO")],
      qualityRequirements: ["Damaged tubing is rejected, never installed and covered", "Open ends stay capped while the walls are open"],
      inspectionPoint: false, definitionOfDone: "Material is stored and handled as the guide requires, damaged tubing is rejected and recorded, and open ends are protected.",
    },
    {
      key: "install-rough", title: "Install the distribution to the design and record it before closing", holdPoint: true, condition: null,
      instructions: "Install the tubing to the designed layout using the selected system's joining method and tools. Support and protect the runs, respect the system's bend and clearance limits, sleeve where the route passes through framing, and photograph each run and connection before anything is closed. Do not conceal a joint that the design can avoid.",
      evidence: [evidence("rough-photos", "Every run and connection photographed before closing", "PHOTO"), evidence("rough-record", "Installed sizes, supports, sleeves and any deviation from the design", "RECORD")],
      qualityRequirements: ["Supports, protection and bend limits follow the selected system's instructions", "Runs and connections are photographed before the walls close"],
      inspectionPoint: true, definitionOfDone: "The installed distribution matches the design, is supported and protected, and every run is photographed before it is covered.",
    },
    {
      key: "fixtures-and-valves", title: "Connect the fixtures and the required valves", holdPoint: false, condition: null,
      instructions: "Make the fixture and appliance connections, install the shut-off valves and any device the code requires for this house, and re-support anything the new route disturbs. Record the actual connections and the valves installed.",
      evidence: [evidence("connection-record", "Fixture and appliance connections, valves and supports installed", "RECORD")],
      qualityRequirements: ["Every fixture has the shut-off the code requires", "Connections are recorded, not assumed from the layout"],
      inspectionPoint: false, definitionOfDone: "Fixtures and valves are connected as designed and recorded, with the required shut-offs installed.",
    },
    {
      key: "pressure-test", title: "Pressure-test the completed system and record the numbers", holdPoint: true, condition: null,
      instructions: "Test the completed system with potable water only, at a pressure at least equal to the expected working pressure but not less than 50 psi and not greater than 160 psi at 73 F, or the value the tubing manufacturer recommends. Do not let the water freeze. Record the gauge reading, the time held, who observed it and the result. A failed or inconclusive test is corrected and retested rather than explained away.",
      evidence: [evidence("test-record", "Test medium, pressure, duration, observer and result", "RECORD"), evidence("test-photos", "The gauge and the tested system at the start and end of the test", "PHOTO")],
      qualityRequirements: ["The test pressure is within the guide's range and the manufacturer's requirement", "A failed test is retested, never passed by explanation"],
      inspectionPoint: true, definitionOfDone: "A dated pressure test within the required range is recorded with its observer and result, and the system holds.",
    },
    {
      key: "disinfect", title: "Disinfect the potable system where it is required", holdPoint: true, condition: "Required where the authority having jurisdiction requires the disinfection of a new or repaired potable water system. Otherwise record the disposition.",
      instructions: "Where the local code or health authority requires it, disinfect the new potable system by the method that authority prescribes, and record the method, the concentration, the contact time and the flush. Also record the date the system was put into use.",
      evidence: [evidence("disinfection-record", "Required method, concentration, contact time, flush and the authority that requires it", "RECORD")],
      qualityRequirements: ["The method is the one the local authority prescribes, not a generic assumption", "The record shows completion, not an intention"],
      inspectionPoint: true, definitionOfDone: "The required disinfection is completed and recorded by the prescribed method, or the disposition if the authority does not require it.",
    },
    {
      key: "repipe-release", title: "Accept the record and release the walls to close", holdPoint: true, condition: null,
      instructions: "The named reviewer checks the installed layout, the pressure-test record, the disinfection record and any required inspection, then records the release decision before the walls are closed. A checklist alone is not proof of acceptance.",
      evidence: [evidence("repipe-release-record", "Named reviewer, evidence reviewed, inspection result and release decision", "REVIEW")],
      qualityRequirements: ["The reviewer has seen the test and installation records", "The release is written before the walls close"],
      inspectionPoint: true, definitionOfDone: "A named reviewer has accepted the layout, the test and the disinfection, and released the walls to close in writing.",
    },
  ],
  identity: { trade: "Plumbing", category: "Potable water distribution", unit: "each" },
  clientDescription: "Replacing the home's hot and cold water piping with a PEX system, including the designed layout, the pressure test of the completed system and the disinfection where it is required, so the walls are only closed over work that was tested.",
  allowances: ["No material allowance is implied: the tubing, fittings, manifolds and valves are measured from the design and priced from the current dated supplier quote for this job."],
  costModel: {
    basis: "Priced per job from the fixture count, the designed layout and the measured runs, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded opening, routing, joining, supporting, testing and closing hours at documented replacement rates.",
    materials: "The selected tubing, fittings, manifolds, valves, insulation and supports at the current dated supplier quote.",
    equipment: "The joining tools the selected system requires, including rental, calibration and consumables.",
    productivity: "Actual installer hours per fixture and per measured run, accumulated across completed repipes rather than assumed.",
    waste: "Measured tubing quantities plus the cutting waste the designed layout produces.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit or a return visit to test.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of the old piping and the debris the openings produce.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed repipes; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Occupied home with limited shutdown windows", "Two-storey or slab routing", "Concealed damage found behind the walls", "Local inspection or disinfection requirement"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The fixture list and the plan are settled", "The route through the framing is agreed with the trades that share it", "The water is shut off and the authority's permit requirement is known"],
    successors: ["Inspection acceptance where required", "Insulation and drywall closing the routes", "Fixture set and finish work"],
    tradeResponsibility: "The recorded competent installer performs the repipe and the test; where the jurisdiction requires a licensed plumber or a permitted inspection, both are named per job; Flipside QC reviews the layout, the test and the disinfection record and releases the walls to close.",
    expectedDuration: "Recorded per job; the pressure test and any inspection usually need the system to hold before anything is closed, which can add a day.",
    crewAssumptions: ["One competent plumber plus a helper for opening and routing", "QC review time, and a return visit when testing cannot follow installation the same day"],
    selectionRequirements: ["Tubing, fitting system and manifolds confirmed before ordering", "Fixture and valve selections confirmed so the connections match what will be installed"],
    procurementRequirements: ["Tubing, fittings and the joining tools on site before the water is shut off", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Plumbing permit and the inspection sequence recorded before work, including the rough-in inspection before the walls close and any disinfection requirement"],
  },
});
