import { Prisma, PrismaClient } from "@prisma/client";
import { DEFAULT_ORG_ID } from "./constants";

/**
 * Selections, judged by lead time and by the allowance they were made against.
 *
 * Most renovations lose margin in selections, and the story's hall bathroom is the example: an allowance,
 * three genuine choices, and a client who is told the truth about what each one does to the budget before
 * they choose. Two things make that possible, and both are arithmetic over records:
 *
 * - **a selection deadline**, computed as the construction need date minus the item's lead time minus the
 *   buffer the company keeps, so a long-lead item surfaces while it is still fixable;
 * - **the allowance impact**, so a choice is described as what it does to the category and to the project
 *   rather than as a price on its own.
 */

export class SelectionError extends Error {}
/** The slack the company keeps between ordering something and needing it on site. */
export const LEAD_TIME_BUFFER_DAYS = 3;
const DECIDED = ["APPROVED", "ORDERED", "RECEIVED", "INSTALLED"];
const days = (value: number) => value * 86_400_000;

export type SelectionRisk = {
  itemId: string; jobId: string; jobName: string; sheetName: string; category: string; itemName: string;
  state: "DECIDED" | "OVERDUE" | "AT_RISK" | "NOT_DATED";
  needDate: string | null; leadTimeDays: number; latestOrderDate: string | null;
  allowance: string; chosen: string; variance: string;
  detail: string;
};

/**
 * Every selection that is not yet decided, with the date it had to be ordered by. `asOf` exists so the
 * arithmetic is testable rather than dependent on the day it runs.
 */
export async function selectionRisk(db: PrismaClient, options: {jobId?: string; asOf?: Date} = {}): Promise<SelectionRisk[]> {
  const asOf = options.asOf ?? new Date();
  const sheets = await db.selectionSheet.findMany({
    where: { job: { organizationId: DEFAULT_ORG_ID, ...(options.jobId ? {id: options.jobId} : {}) } },
    include: { job: { select: { id: true, jobName: true } }, items: { orderBy: { requiredByDate: "asc" } } },
  });
  const risks: SelectionRisk[] = [];
  for (const sheet of sheets) for (const item of sheet.items) {
    const latest = item.requiredByDate ? new Date(item.requiredByDate.getTime() - days(item.leadTimeDays + LEAD_TIME_BUFFER_DAYS)) : null;
    // A decision closes the item; otherwise an undated selection cannot be judged (a gap, not a pass), a
    // passed order date is overdue, and anything else still has time but is worth surfacing.
    const state = DECIDED.includes(String(item.decisionStatus)) ? "DECIDED" as const
      : !latest ? "NOT_DATED" as const
      : asOf > latest ? "OVERDUE" as const
      : "AT_RISK" as const;
    const variance = item.targetBudget.minus(item.allowanceAmount);
    risks.push({
      itemId: item.id, jobId: sheet.job.id, jobName: sheet.job.jobName, sheetName: sheet.sheetName, category: item.category, itemName: item.itemName,
      state, needDate: item.requiredByDate?.toISOString().slice(0, 10) ?? null, leadTimeDays: item.leadTimeDays,
      latestOrderDate: latest?.toISOString().slice(0, 10) ?? null,
      allowance: item.allowanceAmount.toFixed(2), chosen: item.targetBudget.toFixed(2), variance: variance.toFixed(2),
      detail: state === "DECIDED" ? `Decided: ${String(item.decisionStatus).toLowerCase().replaceAll("_", " ")}, ${(item.procurementStatus ?? "status not recorded").toLowerCase()}. It was needed by ${item.requiredByDate?.toISOString().slice(0, 10) ?? "no date"}.`
        : !latest ? `No need date is recorded, so this cannot be judged against its ${item.leadTimeDays}-day lead time. That is a gap, not a pass.`
        : `Needed by ${item.requiredByDate!.toISOString().slice(0, 10)} with a ${item.leadTimeDays}-day lead time and a ${LEAD_TIME_BUFFER_DAYS}-day buffer, so it had to be ordered by ${latest.toISOString().slice(0, 10)}${state === "OVERDUE" ? " - that date has passed and the selection is not decided" : ""}.`,
    });
  }
  return risks;
}

/** The allowance roll-up for one sheet, category by category, in the form the client is shown. */
export async function selectionAllowances(db: PrismaClient, jobId: string) {
  const items = await db.selectionItem.findMany({ where: { selectionSheet: { jobId, job: { organizationId: DEFAULT_ORG_ID } } }, orderBy: [{category: "asc"}, {itemName: "asc"}] });
  const categories = [...new Set(items.map(item => item.category))].map(category => {
    const inCategory = items.filter(item => item.category === category);
    const allowance = inCategory.reduce((sum, item) => sum.plus(item.allowanceAmount), new Prisma.Decimal(0));
    const chosen = inCategory.reduce((sum, item) => sum.plus(item.targetBudget), new Prisma.Decimal(0));
    return { category, items: inCategory.length, allowance: allowance.toFixed(2), chosen: chosen.toFixed(2), variance: chosen.minus(allowance).toFixed(2) };
  });
  const allowance = items.reduce((sum, item) => sum.plus(item.allowanceAmount), new Prisma.Decimal(0));
  const chosen = items.reduce((sum, item) => sum.plus(item.targetBudget), new Prisma.Decimal(0));
  return { jobId, items: items.length, categories,
    allowance: allowance.toFixed(2), chosen: chosen.toFixed(2), variance: chosen.minus(allowance).toFixed(2),
    overBy: categories.filter(category => Number(category.variance) > 0).reduce((sum, category) => sum + Number(category.variance), 0).toFixed(2),
    underBy: Math.abs(categories.filter(category => Number(category.variance) < 0).reduce((sum, category) => sum + Number(category.variance), 0)).toFixed(2) };
}

// ─── The client's half ────────────────────────────────────────────────────────

export type ClientSelectionOption = {
  id: string; optionName: string; tier: string; cost: string; vendor: string | null; productUrl: string | null;
  imageUrl: string | null; pros: string | null; cons: string | null; recommended: boolean;
  /** This choice's cost against the item's allowance, in the words the client is shown. */
  variance: string; overAllowance: boolean;
};

export type ClientSelectionItem = {
  id: string; category: string; itemName: string; roomArea: string | null;
  allowance: string; leadTimeDays: number; requiredByDate: string | null; latestOrderDate: string | null;
  decided: boolean; decision: string; chosen: string; variance: string; changeOrderNeeded: boolean;
  /** True when the order date has passed and the item is still undecided - the reason to decide now. */
  overdue: boolean;
  options: ClientSelectionOption[];
};

export type ClientSelectionSheet = {
  id: string; sheetName: string; roomArea: string | null; dueDate: string | null; status: string;
  items: ClientSelectionItem[]; undecided: number;
};

/**
 * What the client sees: every selection, its allowance, its options and what each choice does to the budget.
 *
 * The same arithmetic the office uses, shown to the person it affects - including the fact that choosing
 * nothing has a deadline. Resolved by the portal token, which is the only credential a client has.
 */
export async function clientSelectionView(db: PrismaClient, token: string) {
  const job = await db.job.findUnique({ where: { portalToken: token },
    select: { id: true, jobName: true, organizationId: true, clientProfileId: true } });
  if (!job) return null;
  const sheets = await db.selectionSheet.findMany({
    where: { jobId: job.id },
    orderBy: { createdAt: "asc" },
    include: { items: { orderBy: [{ category: "asc" }, { itemName: "asc" }], include: { options: { orderBy: { unitCost: "asc" } } } } },
  });
  const asOf = new Date();
  const view = sheets.map((sheet) => {
    const items: ClientSelectionItem[] = sheet.items.map((item) => {
      const decided = DECIDED.includes(String(item.decisionStatus));
      const latest = item.requiredByDate ? new Date(item.requiredByDate.getTime() - days(item.leadTimeDays + LEAD_TIME_BUFFER_DAYS)) : null;
      return {
        id: item.id, category: item.category, itemName: item.itemName, roomArea: item.roomArea,
        allowance: item.allowanceAmount.toFixed(2), leadTimeDays: item.leadTimeDays,
        requiredByDate: item.requiredByDate?.toISOString().slice(0, 10) ?? null,
        latestOrderDate: latest?.toISOString().slice(0, 10) ?? null,
        decided, decision: String(item.decisionStatus).toLowerCase().replaceAll("_", " "),
        chosen: item.targetBudget.toFixed(2),
        variance: item.targetBudget.minus(item.allowanceAmount).toFixed(2),
        changeOrderNeeded: item.changeOrderNeeded,
        overdue: !decided && latest !== null && asOf > latest,
        options: item.options.map((option) => {
          const variance = option.unitCost.minus(item.allowanceAmount);
          return {
            id: option.id, optionName: option.optionName, tier: String(option.tier), cost: option.unitCost.toFixed(2),
            vendor: option.vendor, productUrl: option.productUrl, imageUrl: option.imageUrl,
            pros: option.pros, cons: option.cons, recommended: option.contractorRecommendation,
            variance: variance.toFixed(2), overAllowance: variance.gt(0),
          };
        }),
      };
    });
    return { id: sheet.id, sheetName: sheet.sheetName, roomArea: sheet.roomArea,
      dueDate: sheet.dueDate?.toISOString().slice(0, 10) ?? null, status: String(sheet.status),
      items, undecided: items.filter((item) => !item.decided).length };
  });
  return { job: { id: job.id, jobName: job.jobName }, sheets: view };
}

export type ClientDecisionResult = {
  status: "APPROVED" | "NEEDS_REVISION";
  itemId: string; optionName: string | null; variance: string; changeOrderNeeded: boolean;
};

/**
 * Record the client's own decision.
 *
 * Choosing an option writes the choice, its variance against the allowance and an approval naming who made
 * it; going over the allowance raises the change-order trigger rather than hiding it. Asking for something
 * else records the request against the job and leaves the item undecided, because a question is not a choice.
 * The token is the whole credential, so the item is re-resolved through the job it belongs to before anything
 * is written - and a second decision on the same item is refused rather than overwriting the first.
 */
export async function recordClientSelectionDecision(db: PrismaClient, options: {
  token: string; selectionItemId: string; signerName: string; optionId?: string | null; customRequest?: string | null;
}): Promise<ClientDecisionResult> {
  const signerName = options.signerName.trim();
  if (signerName.length < 2) throw new SelectionError("Enter the name of the person making this choice.");
  const job = await db.job.findUnique({ where: { portalToken: options.token },
    select: { id: true, organizationId: true, clientProfileId: true } });
  if (!job) throw new SelectionError("That link is not valid for this project.");
  const item = await db.selectionItem.findFirst({
    where: { id: options.selectionItemId, selectionSheet: { jobId: job.id } },
    include: { options: true, selectionSheet: { select: { jobId: true } } },
  });
  if (!item) throw new SelectionError("That selection is not part of this project.");
  if (DECIDED.includes(String(item.decisionStatus))) throw new SelectionError("That selection has already been decided. Ask your contractor if you want to change it.");

  const customRequest = (options.customRequest ?? "").trim();
  if (!options.optionId) {
    if (customRequest.length < 10) throw new SelectionError("Describe what you would like instead, in a sentence or two.");
    await db.$transaction(async (tx) => {
      await tx.activity.create({ data: { relatedJobId: job.id, relatedProfileId: job.clientProfileId,
        activityType: "NOTE", subject: "Selection request (via portal)",
        body: `${item.itemName} (${item.category}): ${customRequest}`, dueDate: new Date() } });
      await tx.selectionItem.update({ where: { id: item.id }, data: { decisionStatus: "NEEDS_REVISION", notes: `Client request: ${customRequest}` } });
      await tx.auditEvent.create({ data: { organizationId: job.organizationId, actorUserId: null,
        action: "CLIENT_SELECTION_REQUESTED", entityType: "SelectionItem", entityId: item.id,
        metadata: { signerName, request: customRequest } } });
    });
    return { status: "NEEDS_REVISION", itemId: item.id, optionName: null, variance: "0.00", changeOrderNeeded: false };
  }

  const option = item.options.find((candidate) => candidate.id === options.optionId);
  if (!option) throw new SelectionError("That option is not offered for this selection.");
  const variance = option.unitCost.minus(item.allowanceAmount);
  const changeOrderNeeded = variance.gt(0);
  await db.$transaction(async (tx) => {
    await tx.selectionItem.update({ where: { id: item.id }, data: {
      selectedOptionId: option.id, decisionStatus: "APPROVED", targetBudget: option.unitCost,
      priceVariance: variance, changeOrderNeeded,
      notes: `Client chose ${option.optionName}${changeOrderNeeded ? ` - ${variance.toFixed(2)} over the allowance, change order required` : ""}.` } });
    await tx.clientApproval.create({ data: { selectionItemId: item.id, approvalType: "SELECTION",
      status: "APPROVED", approvedAt: new Date(), signerName, notes: option.optionName } });
    await tx.auditEvent.create({ data: { organizationId: job.organizationId, actorUserId: null,
      action: "CLIENT_SELECTION_APPROVED", entityType: "SelectionItem", entityId: item.id,
      metadata: { signerName, optionId: option.id, optionName: option.optionName,
        cost: option.unitCost.toFixed(2), allowance: item.allowanceAmount.toFixed(2), variance: variance.toFixed(2), changeOrderNeeded } } });
  });
  return { status: "APPROVED", itemId: item.id, optionName: option.optionName, variance: variance.toFixed(2), changeOrderNeeded };
}
