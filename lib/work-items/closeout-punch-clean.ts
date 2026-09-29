import { workItemSchema, type WorkItemContent } from "../work-item-pilot";

const evidence = (key: string, label: string, kind: "PHOTO" | "RECORD" | "REVIEW") => ({ key, label, kind, required: true as const });

/**
 * Closeout: punch, clean, walkthrough and handover.
 *
 * The published anchor for this scope is the renovation cleaning-and-verification requirement in 40 CFR
 * Part 745 (the lead-safe renovation work practice standards), which is what makes "cleaned" a recorded
 * result rather than an opinion. Everything else here - the punch list, the walkthrough and the handover
 * package - is the company's own process, and the definition records it as such rather than dressing it in a
 * citation it does not have.
 */
export const closeoutPunchClean: WorkItemContent = workItemSchema.parse({
  templateCode: "FS-CLOSEOUT-PUNCH-CLEAN",
  name: "Closeout punch clean and handover",
  edition: "2026-09-29-v1",
  purpose: "Internal planning template for closing a job out: punch list, final clean with its verification record, client walkthrough, and the handover package including the home record. Adoption retains this plan; each job still needs its own punch list, its own cleaning verification where the work disturbs painted or coated surfaces, and its own client acceptance.",
  scope: [
    "Walking the finished work against the agreed scope, recording every open item with a photograph and a close-out date, completing the clean-up and the cleaning verification the applicable rule requires, and holding the client walkthrough that ends in a recorded acceptance and the handover package.",
    "Closeout of the work performed under this contract. Warranty work, post-handover service and any open item that becomes a new scope are recorded separately rather than folded into closeout.",
  ],
  exclusions: [
    "Warranty or service work after handover, and any open item the client chooses not to have corrected.",
    "Cleaning of surfaces the client's own trades or furniture affected, and any work the contract did not include.",
  ],
  assumptions: [
    "Draft the punch list from a recorded walk of the actual work, item by item - a punch list written from memory is a claim, not a record.",
    "Where the work disturbs painted or coated surfaces in a pre-1978 home, the cleaning and its verification follow the applicable rule, and the verification record is retained with the job.",
    "Flipside QC is named per job. Template adoption is not the client's acceptance, and completion is claimed only after the walkthrough record exists.",
  ],
  costInputs: [
    "Estimated closeout hours from the job's size and finish level, then the actual hours recorded for punch, clean and walkthrough.",
    "The cleaning consumables, protection removal and any specialty cleaning the surfaces require.",
    "Any third-party cleaning verification or clearance the applicable rule requires, priced from the actual service.",
    "Recorded hours for punch corrections, deep clean and walkthrough at documented replacement rates, plus the cost of the handover package and the home record. Apply documented risk before the target gross margin; no default material price or production-hour allowance is invented.",
  ],
  reviewerPolicy: "The named Flipside reviewer owns closeout: the punch walk, the cleaning verification record and the client walkthrough. The client's acceptance is recorded by the client or by the reviewer with the client's written confirmation. No completion claim is made before that record exists.",
  source: {
    title: "Protection of Environment: Lead-Based Paint Poisoning Prevention in Certain Residential Structures - work practice standards (40 CFR Part 745)",
    url: "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-40?part=745",
    edition: "40 CFR Part 745, current eCFR text",
    retrievedAt: "2026-09-29",
    sha256: "1d59c933b4306da294f10a85f72a956d7c011f27a7130f63becf07be19835542",
    pages: "section 745.85 (work practice standards, including post-renovation cleaning and the cleaning verification that must be completed and documented before the work area is turned over) and its definitions; the eCFR text is cited by section because it is served as HTML. The rest of this scope - punch list, walkthrough and handover package - is the company's own process and is recorded as such, not attributed to this source",
  },
  steps: [
    {
      key: "punch-walk", title: "Walk the work and write the punch list item by item", holdPoint: true, condition: null,
      instructions: "Walk every room of the performed scope against the agreed scope and the specifications, and record each open item with a photograph, its location, the trade responsible and a close-out date. Record the walk itself, who attended and what was left deliberately excluded.",
      evidence: [evidence("punch-photos", "Each open item photographed with its location", "PHOTO"), evidence("punch-list", "Item, location, responsible trade and close-out date", "RECORD")],
      qualityRequirements: ["Every item is photographed at its location", "Exclusions are recorded, not silently dropped"],
      inspectionPoint: true, definitionOfDone: "A punch list exists with each item photographed, located, assigned and dated, and the walk is recorded.",
    },
    {
      key: "punch-correct", title: "Correct the punch items and record each correction", holdPoint: false, condition: null,
      instructions: "Correct the listed items, recording each correction against its item with a photograph and the date it was closed. Leave an item open rather than closing it on a verbal assurance.",
      evidence: [evidence("correction-photos", "Each corrected item after the repair", "PHOTO"), evidence("correction-record", "Item, correction, date closed and who closed it", "RECORD")],
      qualityRequirements: ["Corrections are photographed against their item", "Open items stay open with a reason"],
      inspectionPoint: false, definitionOfDone: "Every punch item is either corrected and photographed or recorded as still open with its reason.",
    },
    {
      key: "clean", title: "Complete the final clean to the recorded standard", holdPoint: true, condition: null,
      instructions: "Clean the work area to the standard the job records - surfaces, fixtures, windows and floors - remove protection and debris, and record what was cleaned and what the client's own work excluded. Where the work disturbed painted or coated surfaces in a pre-1978 home, follow the applicable cleaning procedure rather than a general clean.",
      evidence: [evidence("clean-photos", "Cleaned rooms before the client walk", "PHOTO"), evidence("clean-record", "Areas cleaned, protection removed and any excluded area", "RECORD")],
      qualityRequirements: ["The clean covers the areas the work affected", "The applicable cleaning procedure is followed where it applies"],
      inspectionPoint: true, definitionOfDone: "The area is cleaned to the recorded standard, protection and debris are removed, and the clean is photographed and recorded.",
    },
    {
      key: "clean-verification", title: "Record the cleaning verification where the rule requires it", holdPoint: true, condition: "Required where the work disturbs painted or coated surfaces in a home covered by the lead-safe renovation rule. Otherwise record the disposition and why.",
      instructions: "Carry out the cleaning verification the applicable rule prescribes, record the surfaces checked, the method used, the result, the date and who performed it, and retain it with the job. A failed verification is re-cleaned and re-verified, not explained away.",
      evidence: [evidence("verification-record", "Surfaces checked, method, result, date and the person who performed it", "RECORD")],
      qualityRequirements: ["The verification is recorded in the form the rule requires", "A failed verification is repeated, never waived"],
      inspectionPoint: true, definitionOfDone: "The required cleaning verification is completed and its record retained, or the disposition and its reason are recorded.",
    },
    {
      key: "client-walk", title: "Hold the client walkthrough and record acceptance", holdPoint: true, condition: null,
      instructions: "Walk the client through the finished work, the punch list's state and the systems that were installed, and record the acceptance - including any item the client agrees to leave open - with the date and who confirmed it. Record what was demonstrated, not just that a walk happened.",
      evidence: [evidence("walk-record", "Attendees, date, what was demonstrated and items left open", "RECORD"), evidence("client-acceptance", "Client's recorded acceptance or the list of open items", "REVIEW")],
      qualityRequirements: ["Acceptance is the client's recorded confirmation", "Open items the client accepts are listed explicitly"],
      inspectionPoint: true, definitionOfDone: "The walkthrough is recorded with what was demonstrated, and the client's acceptance or accepted open items are on file.",
    },
    {
      key: "handover-package", title: "Hand over the record the client keeps", holdPoint: true, condition: null,
      instructions: "Assemble and hand over the job's record - the accepted scope, the change orders and their approvals, the retained evidence the client may see, warranty and care information, and the home record for the property - and record what was handed over and when.",
      evidence: [evidence("handover-record", "Documents handed over, the home record and the handover date", "RECORD")],
      qualityRequirements: ["The client receives the record that exists, not a promise of one", "The home record is handed over with the job's own files"],
      inspectionPoint: true, definitionOfDone: "The handover package and the home record are delivered and the handover is recorded.",
    },
  ],
  identity: { trade: "Closeout", category: "Punch list, final clean and handover", unit: "each" },
  clientDescription: "Closing the job out properly: every open item recorded and corrected, the home cleaned and verification completed where it applies, a walkthrough that ends in the client's acceptance, and a handover package including the record of the work.",
  allowances: ["No allowance is implied: closeout hours, cleaning and any third-party verification are estimated from this job's size and recorded as they are incurred."],
  costModel: {
    basis: "Priced per job from its size and finish level, then reconciled to the recorded punch, clean and walkthrough hours. No default material price or production-hour allowance is invented.",
    labor: "Recorded punch-correction, cleaning and walkthrough hours at documented replacement rates.",
    materials: "Cleaning consumables, protection removal and any specialty cleaning the surfaces require at the current dated supplier quote.",
    equipment: "Cleaning and any verification equipment this job requires.",
    productivity: "Actual closeout hours per job, accumulated across completed jobs rather than assumed.",
    waste: "Measured removal of protection, packaging and job debris.",
    mobilization: "Return visits for punch correction, verification or the walkthrough recorded as their own lines.",
    cleanup: "The final clean itself, recorded as its own line rather than absorbed into another trade.",
    disposal: "Final removal and disposal of remaining protection, packaging and debris.",
    rangeBasis: "A low, target and high range is quoted only from comparable completed jobs; until then the estimate rests on the measured basis above.",
    complexityModifiers: ["Punch volume found on the walk", "Occupied home and access for cleaning", "Verification requirement and any third-party testing", "Client availability for the walkthrough"],
    marketIndexNote: "The applicable market cost factor is applied to labour, material and permit costs at pricing time, and the applied index is retained with the scenario.",
  },
  operations: {
    predecessors: ["All other scopes are complete and their punch items are corrected", "Cleaning verification requirements are known for this home's age and the work performed"],
    successors: ["Warranty period and post-handover service, which are recorded separately"],
    tradeResponsibility: "The named Flipside reviewer owns closeout and the client relationship at handover; the cleaning verification, where required, is performed and recorded by the person the rule requires; the client's acceptance is recorded, never assumed.",
    expectedDuration: "Recorded per job; client availability and any re-verification usually set the elapsed time rather than the labour.",
    crewAssumptions: ["Cleaners for the final clean plus the reviewer for the punch walk and the client walkthrough", "A return visit where punch corrections or re-verification are needed"],
    selectionRequirements: ["Nothing to select; the requirements are the agreed scope, the punch list and the applicable verification rule"],
    procurementRequirements: ["Cleaning supplies and any verification service arranged before the final clean is scheduled"],
    permitDependencies: ["Any required cleaning verification or clearance recorded before the area is turned over"],
  },
});
