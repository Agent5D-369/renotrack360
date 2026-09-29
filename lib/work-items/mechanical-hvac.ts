import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Mechanical: replacing the heating and cooling system and its ducts, with the bath exhaust that
 * moves air out of the house.
 *
 * Graded against the ENERGY STAR V3 HVAC Quality Installation guidebook, which is the published
 * checklist form of ASHRAE 62.2 and ANSI/ACCA 5 QI: load calculation, equipment matched to the
 * selection, duct static pressure measured rather than assumed, and combustion appliances drafted
 * or direct-vented with a recorded CO test. It prices nothing - every cost field names the basis to
 * measure on the job.
 */
export const mechanicalHvacReplace: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-HVAC-SPLIT-DUCTED",
  // Named in the estimate's own vocabulary: an accepted line has to recognise this definition before
  // any of its detail matters. "Mechanical", "system" and "ductwork" are what the contract line says.
  name: "Mechanical system and ductwork",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for replacing a residential split system, running new ductwork and venting a bath exhaust to the exterior. Adoption retains this plan; each job still needs its own load calculation, selected equipment, competent installers and recorded verification.",
  scope: [
    "Room-by-room load calculation for this house's plan and orientation, equipment selection matched to an AHRI certificate, removal and replacement of the split system, new supply and return ductwork, an exterior-vented bath exhaust, and the recorded verification that airflow, charge and combustion safety meet the design.",
    "The mechanical scope only. Electrical supply to the equipment, condensate drainage paths, ceilings and access openings, and the finishes that follow are scoped separately unless the job records otherwise.",
  ],
  exclusions: [
    "Duct cleaning, duct sealing of existing runs left in service, zoning controls and any equipment not in the retained selection.",
    "Asbestos, mould or other hazardous remediation, structural changes to create attic access, and any electrical service upgrade the equipment requires.",
  ],
  assumptions: [
    "Measure the house and calculate the load before selecting equipment; the design is not a rule of thumb by square footage.",
    "Verify the current ENERGY STAR and ACCA requirements, the selected equipment's installation instructions and the applicable mechanical code before work. Stop and obtain a reviewed variation when this template does not fit the equipment or the house.",
    "Rick is accountable for Flipside QC. Record the competent installer, the licence the jurisdiction requires, and the permitted inspection sequence for this job.",
  ],
  costInputs: [
    "The load calculation and selected equipment model, because capacity, efficiency and duct design are what the price rests on.",
    "Measured duct lengths and diameters, plenum and transition fabrication, insulation value, sealing method, hangers and access openings actually required.",
    "The current dated supplier quote for the equipment, line set, drain, controls and materials, plus freight and crane or lift time where the job needs it.",
    "Recorded field hours for removal, fabrication, installation, start-up and verification at documented replacement rates, plus any permit, inspection or third-party verification fee. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The recorded competent installer performs the mechanical work; where the jurisdiction requires a licensed contractor or a permitted inspection, both are named per job. Flipside QC reviews the load calculation, the selection, the duct and airflow records and the combustion-safety result, and releases the job in writing. Template adoption is not a commissioning report, a code inspection or permission to cover ducts before they are recorded.",
  source: {
    title: "ENERGY STAR V3 HVAC Quality Installation Guidebook (contractor and rater checklists)",
    url: "https://www.energystar.gov/ia/partners/bldrs_lenders_raters/downloads/ENERGY_STAR_V3_HVAC_Quality_Installation_Guidebook.pdf",
    edition: "ENERGY STAR Qualified Homes V3, guidebook last updated 3/23/2011; requirements align with ASHRAE 62.2-2010 and ANSI/ACCA 5 QI-2010",
    retrievedAt: "2026-09-29",
    sha256: "0a4115319c554f3da2c848efcdd54fb807aad65dc208da16901395c463b2cf36",
    pages: "11-13 (contractor checklist and rater review: full load calculation for the specific house and orientation, equipment and AHRI certificate matching, capacity against design gain, duct static pressure verified against the contractor's values); 97 (combustion appliances drafted or direct-vented, CO test below 25 ppm, combustion-zone depressurisation limit); 111 (footnotes: alignment with ASHRAE 62.2-2010 and ANSI/ACCA 5 QI-2010, and the limits of the checklist); consult the full guidebook and the selected equipment's instructions",
  },
  steps: [
    {
      key: "design-load", title: "Calculate the load and select the equipment on the record", holdPoint: true, condition: null,
      instructions: "Produce a room-by-room load calculation for this house's plan and orientation, then select equipment against it. Record the outdoor design temperatures, orientation, conditioned area, window area and glazing values used, and show the listed capacity against the design gain. Record the ventilation or exhaust design and the rate it must deliver.",
      evidence: [evidence("load-calc", "Full load calculation with its inputs and location", "RECORD"), evidence("selection-record", "Selected equipment and the designed capacity against the design gain", "RECORD"), evidence("design-review", "Named reviewer acceptance of the design basis before ordering", "REVIEW")],
      qualityRequirements: ["The load calculation is for this plan and orientation, not a square-footage rule of thumb", "Selection shows capacity against the design gain and the ventilation rate the house needs"],
      inspectionPoint: true, definitionOfDone: "The load calculation, the selection and the ventilation rate are recorded, and a named reviewer has accepted the design basis before anything is ordered.",
    },
    {
      key: "site-verification", title: "Verify the site conditions the design assumed", holdPoint: true, condition: null,
      instructions: "Before ordering, verify and record what the design assumes: attic or chase access and the duct route, the electrical supply available, the condensate path, equipment clearances, the vent and exhaust terminations, and the space below the unit. Photograph anything that differs from the design and resolve it before ordering or starting.",
      evidence: [evidence("site-photos", "Access, routes, clearances and proposed terminations", "PHOTO"), evidence("site-record", "Measured conditions and every difference from the design with its disposition", "RECORD")],
      qualityRequirements: ["The duct route and equipment location are walked, not assumed from plans", "Any difference from the design is resolved before ordering"],
      inspectionPoint: true, definitionOfDone: "The conditions the design depends on are verified on site, photographed, and every difference has a recorded disposition.",
    },
    {
      key: "equipment-delivery", title: "Confirm the delivered equipment matches the retained selection", holdPoint: false, condition: null,
      instructions: "Record the manufacturer, model and serial numbers of the equipment that actually arrives and confirm they match the retained selection and its AHRI certificate. Store and protect it as the manufacturer requires, and stop for review when a substitution has been made.",
      evidence: [evidence("equipment-record", "Manufacturer, model, serial numbers and the matching AHRI certificate", "RECORD")],
      qualityRequirements: ["Installed equipment matches the retained selection and certificate", "Any substitution is reviewed before installation"],
      inspectionPoint: false, definitionOfDone: "The equipment on site is recorded and matches the retained selection, or the substitution is open for review.",
    },
    {
      key: "duct-install", title: "Install the duct system to the design", holdPoint: true, condition: null,
      instructions: "Fabricate and install the supply and return system to the designed layout, diameters and insulation value. Seal the joints and connections, support and protect the runs, keep them free of crushing and kinks, and record the installed layout and any deviation from the design before the system is closed up.",
      evidence: [evidence("duct-photos", "Installed runs, connections, supports and sealing before closing", "PHOTO"), evidence("duct-record", "Installed diameters, lengths, insulation and sealing method against the design", "RECORD")],
      qualityRequirements: ["Installed duct sizes and layout match the design", "Joints are sealed and runs are supported and protected, never crushed"],
      inspectionPoint: true, definitionOfDone: "The installed duct system matches the design, its sealing and support are photographed, and every deviation is recorded.",
    },
    {
      key: "equipment-set", title: "Set the equipment and make the connections to the instructions", holdPoint: false, condition: null,
      instructions: "Set the unit on its support with the clearances the instructions require, make the line-set, drain and electrical connections, and tighten to the manufacturer's stated values. Record the actual connections, the drain path and the protection installed.",
      evidence: [evidence("set-record", "Connections made, torque or tightening values and the drain path", "RECORD"), evidence("set-photos", "Equipment in place with clearances and connections visible", "PHOTO")],
      qualityRequirements: ["Clearances and connections follow the selected equipment's instructions", "The condensate path is recorded, not assumed"],
      inspectionPoint: false, definitionOfDone: "The equipment is set and connected as the instructions require, and the connections and drain path are recorded.",
    },
    {
      key: "exhaust-vent", title: "Vent the bath exhaust to the exterior and record its airflow", holdPoint: true, condition: null,
      instructions: "Run the exhaust duct to an exterior termination, keep the run as short and straight as the installation allows, fit the required termination and damper, and measure and record the delivered airflow against the designed rate. A fan that terminates in the attic or the building envelope fails this step.",
      evidence: [evidence("exhaust-photos", "Fan, duct route, insulation and the exterior termination", "PHOTO"), evidence("exhaust-record", "Measured airflow against the designed ventilation rate", "RECORD")],
      qualityRequirements: ["The exhaust terminates outdoors, not in the attic or a wall cavity", "Delivered airflow is measured against the design"],
      inspectionPoint: true, definitionOfDone: "The exhaust is ducted outside, its route is photographed, and measured airflow meets the designed rate or the item stays open.",
    },
    {
      key: "charge-and-airflow", title: "Verify charge, airflow and static pressure against the design", holdPoint: true, condition: null,
      instructions: "Start the system and verify the refrigerant charge against the selected equipment's target subcooling or superheat, measure the supply and return static pressures against the retained design values, and verify delivered airflow to each space. Record the measured numbers, not a statement that the system was checked.",
      evidence: [evidence("charge-record", "Measured subcooling or superheat against the target, with ambient conditions", "RECORD"), evidence("airflow-record", "Static pressures and delivered airflow against the design values", "RECORD")],
      qualityRequirements: ["Charge is verified by measurement against the target, not by feel", "Static pressure is measured and compared with the retained design values"],
      inspectionPoint: true, definitionOfDone: "Charge, static pressure and airflow are measured and recorded against the design, or the system stays open until they are.",
    },
    {
      key: "combustion-release", title: "Record combustion safety and accept the whole installation", holdPoint: true, condition: "Required where a furnace, boiler or water heater sits inside the home's pressure boundary. Record the disposition when no combustion appliance is inside it.",
      instructions: "Where combustion appliances are inside the pressure boundary, record that they are mechanically drafted or direct-vented, or, in the climate zones the guidebook permits, the recorded CO test below 25 ppm and the combustion-zone depressurisation result. Then record the acceptance: the reviewer, the evidence seen, any required inspection, and the release decision.",
      evidence: [evidence("combustion-record", "Draft or direct-vent configuration, or the CO and depressurisation results", "RECORD"), evidence("mechanical-release", "Named reviewer, evidence reviewed, inspection result and release decision", "REVIEW")],
      qualityRequirements: ["Combustion appliances are drafted or direct-vented, or the recorded test permits the alternative", "The acceptance names a reviewer and the evidence they saw"],
      inspectionPoint: true, definitionOfDone: "Combustion safety is recorded, and a named reviewer has accepted the whole installation with the evidence and any inspection result.",
    },
  ],
  identity: { trade: "Mechanical", category: "HVAC, ducts and ventilation", unit: "each" },
  clientDescription: "Replacing the home's heating and cooling system and its ductwork, and venting the bath exhaust outdoors, including the load calculation, the equipment selection and the recorded measurements that show the system was sized, installed and verified rather than assumed.",
  allowances: ["No equipment allowance is implied: the selected equipment and materials are priced from the current dated supplier quote for this job."],
  costModel: {
    basis: "Priced per job from the calculated load, the selected equipment and the measured duct system, plus recorded field hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded removal, fabrication, installation, start-up and verification hours at documented replacement rates.",
    materials: "The selected equipment, line set, drain, controls, duct materials, insulation, sealing and termination at the current dated supplier quote.",
    equipment: "Lift, crane, recovery and evacuation equipment, and any duct-cleaning or access equipment this site actually requires.",
    productivity: "Actual installer hours per selected system and per measured duct run, accumulated across completed jobs rather than assumed.",
    waste: "Measured duct and material quantities plus the fabricated offcuts this layout produces.",
    mobilization: "Mobilization and site setup recorded when the job needs a separate visit, a crane day or a second crew.",
    cleanup: "Protection and cleanup recorded as its own line rather than absorbed silently.",
    disposal: "Removal and disposal of the replaced equipment, refrigerant recovered and documented, and any duct or debris haul-away.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed installations; until then the estimate rests on the calculated and measured basis above.",
    complexityModifiers: ["Attic or crawlspace access and summer heat", "Existing duct conditions found on site", "Crane or lift requirement", "Occupied home and schedule compression"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["The plan and its equipment location are settled", "Electrical supply and condensate paths are available or separately scoped", "Attic or chase access is opened, because the design is verified on site before ordering"],
    successors: ["Electrical connections and any service work", "Insulation and drywall closing the duct routes", "Interior finishes and the final clean"],
    tradeResponsibility: "The recorded competent installer performs the mechanical work and the start-up; where the jurisdiction requires a licensed contractor or a permitted inspection, both are named per job; Flipside QC reviews the load calculation, duct and airflow records and combustion safety and releases the work.",
    expectedDuration: "Recorded per job; the load calculation and equipment lead time usually set the start date rather than the field work.",
    crewAssumptions: ["One competent mechanical installer plus a helper for equipment setting", "QC review time, and a second visit when verification cannot follow installation the same day"],
    selectionRequirements: ["Comfort equipment, controls and any thermostats confirmed before ordering", "Exhaust fan and termination selected so the duct route can be confirmed"],
    procurementRequirements: ["Equipment and duct materials on site before demolition of the old system where the home is occupied", "Supplier quote dated and attached to the price"],
    permitDependencies: ["Mechanical and electrical permits and any required inspection recorded before work, including the rough-in inspection before ducts are covered"],
  },
});
