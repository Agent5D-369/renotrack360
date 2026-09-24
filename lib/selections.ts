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
