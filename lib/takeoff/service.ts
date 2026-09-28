import { Prisma, PrismaClient, TakeoffSource, TakeoffStatus } from "@prisma/client";
import { z } from "zod";
import { callLLM, AiRuntimeError } from "@/lib/ai";
import { calculateLineItem, calculateQuoteTotals } from "@/lib/calculations";
import { categoryForPhase } from "@/lib/field-estimate-wizard";
import { takeoffInOrganization } from "@/lib/company-scope";
import {
  parseTakeoffProposal,
  promptDigest,
  takeoffProposalPrompt,
  TakeoffProposalError,
  TAKEOFF_WORKFLOW_KEY,
} from "./ai";
import { buildTakeoffRollup, type TakeoffAreaInput, type TakeoffRollup } from "./rollup";
import { scopeGroupForRoomType, scopeItemByKey, standardCountByKey, STANDARD_COUNTS } from "./scope-library";

export class TakeoffError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TakeoffError";
  }
}

export const takeoffInclude = {
  areas: { orderBy: { sortOrder: "asc" } },
  counts: { orderBy: { sortOrder: "asc" } },
  scopeItems: { orderBy: { sortOrder: "asc" } },
  proposals: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.TakeoffInclude;

export type TakeoffRecord = Prisma.TakeoffGetPayload<{ include: typeof takeoffInclude }>;

const storedOpeningSchema = z.object({
  kind: z.enum(["DOOR", "WINDOW", "OTHER"]),
  label: z.string().max(120).optional(),
  widthIn: z.number().finite().nonnegative().max(20_000),
  heightIn: z.number().finite().nonnegative().max(20_000),
  count: z.number().finite().nonnegative().max(1_000),
  deduct: z.boolean(),
});

export function parseStoredOpenings(value: unknown): z.infer<typeof storedOpeningSchema>[] {
  const parsed = z.array(storedOpeningSchema).safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

function decimalToNumber(value: Prisma.Decimal | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value.toFixed(3));
}

export async function loadTakeoff(
  db: PrismaClient,
  organizationId: string,
  takeoffId: string,
): Promise<TakeoffRecord> {
  const record = await db.takeoff.findFirst({
    where: takeoffInOrganization(organizationId, { id: takeoffId }),
    include: takeoffInclude,
  });
  if (!record) throw new TakeoffError("That takeoff was not found for this company.");
  return record;
}

/** Translate stored rows into the pure engine's input without touching the database. */
export function takeoffEnginesInput(record: TakeoffRecord) {
  const areas: TakeoffAreaInput[] = record.areas.map((area) => ({
    id: area.id,
    name: area.name,
    roomType: area.roomType,
    included: area.included,
    mode: area.mode,
    lengthIn: area.lengthIn,
    widthIn: area.widthIn,
    heightIn: area.heightIn,
    openings: parseStoredOpenings(area.openings),
  }));
  const counts = record.counts.map((row) => ({
    key: row.key,
    label: row.label,
    unit: row.unit,
    category: row.category,
    quantity: decimalToNumber(row.quantity),
  }));
  const scope = record.scopeItems
    .filter((row) => row.selected)
    .map((row) => ({ itemKey: row.itemKey, areaId: row.areaId }));
  return { areas, counts, scope };
}

export type TakeoffView = {
  record: TakeoffRecord;
  rollup: TakeoffRollup;
  scope: Array<{
    id: string;
    areaId: string | null;
    areaName: string | null;
    itemKey: string;
    label: string;
    phase: string;
    unit: string;
    source: TakeoffSource;
    selected: boolean;
    notes: string | null;
    /** The number that will be priced, plus where it came from. */
    quantity: number | null;
    basis: string | null;
    computedQuantity: number | null;
    computedBasis: string | null;
    /** True when the takeoff cannot yet justify a number. */
    needsQuantity: boolean;
  }>;
};

/**
 * Build the read model the estimator reviews. A stored quantity is authoritative when a person
 * entered it; otherwise the computed takeoff value stands.
 */
export function buildTakeoffView(record: TakeoffRecord): TakeoffView {
  const rollup = buildTakeoffRollup(takeoffEnginesInput(record));
  const computedByKey = new Map(
    rollup.scope.map((line) => [`${line.areaId ?? ""}::${line.itemKey}`, line]),
  );
  const areaNameById = new Map(record.areas.map((area) => [area.id, area.name]));

  const scope = record.scopeItems.map((row) => {
    const computed = computedByKey.get(`${row.areaId ?? ""}::${row.itemKey}`);
    const storedQuantity = row.quantity === null ? null : decimalToNumber(row.quantity);
    const quantity = storedQuantity ?? computed?.resolved?.quantity ?? null;
    const basis = row.quantityBasis ?? computed?.resolved?.basis ?? null;
    return {
      id: row.id,
      areaId: row.areaId,
      areaName: row.areaId ? areaNameById.get(row.areaId) ?? null : null,
      itemKey: row.itemKey,
      label: row.label,
      phase: row.phase,
      unit: row.unit,
      source: row.source,
      selected: row.selected,
      notes: row.notes,
      quantity,
      basis,
      computedQuantity: computed?.resolved?.quantity ?? null,
      computedBasis: computed?.resolved?.basis ?? null,
      needsQuantity: quantity === null || quantity <= 0,
    };
  });

  return { record, rollup, scope };
}

/**
 * Recompute the quantities the takeoff can justify. A number a person typed is never overwritten,
 * which is what keeps an estimate able to say where each figure came from.
 */
export async function refreshScopeQuantities(
  db: PrismaClient,
  organizationId: string,
  takeoffId: string,
): Promise<{ resolved: number; unresolved: number; preserved: number }> {
  const record = await loadTakeoff(db, organizationId, takeoffId);
  const rollup = buildTakeoffRollup(takeoffEnginesInput(record));
  const computedByKey = new Map(
    rollup.scope.map((line) => [`${line.areaId ?? ""}::${line.itemKey}`, line.resolved]),
  );

  let resolved = 0;
  let unresolved = 0;
  let preserved = 0;

  await db.$transaction(async (tx) => {
    for (const row of record.scopeItems) {
      if (row.source === TakeoffSource.MANUAL) {
        preserved += 1;
        continue;
      }
      const computed = computedByKey.get(`${row.areaId ?? ""}::${row.itemKey}`) ?? null;
      if (computed && computed.quantity > 0) {
        resolved += 1;
        await tx.takeoffScopeItem.update({
          where: { id: row.id },
          data: {
            quantity: new Prisma.Decimal(computed.quantity),
            quantityBasis: computed.basis,
            resolution: "RESOLVED",
          },
        });
      } else {
        unresolved += 1;
        await tx.takeoffScopeItem.update({
          where: { id: row.id },
          data: { quantity: null, quantityBasis: null, resolution: "UNRESOLVED" },
        });
      }
    }
  });

  return { resolved, unresolved, preserved };
}

/** Seed the standard counted items so the field sheet's count list is never forgotten. */
export async function seedStandardCounts(
  tx: Prisma.TransactionClient,
  takeoffId: string,
): Promise<void> {
  await tx.takeoffCount.createMany({
    data: STANDARD_COUNTS.map((entry, index) => ({
      takeoffId,
      key: entry.key,
      label: entry.label,
      unit: entry.unit,
      category: entry.category,
      quantity: new Prisma.Decimal(0),
      source: TakeoffSource.ENGINE,
      sortOrder: index,
    })),
    skipDuplicates: true,
  });
}

/**
 * Recompute the standard scope a room type implies, without discarding anything a person changed.
 * Rows already present keep their entered quantity and notes; rows for scope that is no longer
 * applicable are deselected rather than deleted so history survives.
 */
export async function syncStandardScope(
  tx: Prisma.TransactionClient,
  record: Pick<TakeoffRecord, "id" | "areas" | "scopeItems">,
): Promise<{ added: number; deselected: number }> {
  const applicable = new Map<string, { itemKey: string; label: string; phase: string; unit: string; sortOrder: number }>();
  let order = 0;
  for (const item of scopeGroupForRoomType("WHOLE_HOUSE").items) {
    applicable.set(`::${item.key}`, { itemKey: item.key, label: item.label, phase: item.phase, unit: item.unit, sortOrder: order++ });
  }
  for (const area of record.areas) {
    for (const item of scopeGroupForRoomType(area.roomType).items) {
      applicable.set(`${area.id}::${item.key}`, { itemKey: item.key, label: item.label, phase: item.phase, unit: item.unit, sortOrder: order++ });
    }
  }

  const existing = new Set(record.scopeItems.map((row) => `${row.areaId ?? ""}::${row.itemKey}`));
  const toAdd = [...applicable.entries()].filter(([key]) => !existing.has(key));
  let added = 0;
  if (toAdd.length) {
    const created = await tx.takeoffScopeItem.createMany({
      data: toAdd.map(([key, item]) => ({
        takeoffId: record.id,
        areaId: key.split("::")[0] || null,
        itemKey: item.itemKey,
        label: item.label,
        phase: item.phase,
        unit: item.unit,
        selected: false,
        source: TakeoffSource.ENGINE,
        sortOrder: item.sortOrder,
      })),
      skipDuplicates: true,
    });
    added = created.count;
  }

  const stale = record.scopeItems.filter((row) => row.selected && !applicable.has(`${row.areaId ?? ""}::${row.itemKey}`));
  if (stale.length) {
    await tx.takeoffScopeItem.updateMany({
      where: { id: { in: stale.map((row) => row.id) } },
      data: { selected: false },
    });
  }
  return { added, deselected: stale.length };
}

export type DraftProposalResult = {
  proposalId: string;
  summary: string;
  areas: number;
  scopeItems: number;
  missingInformation: string[];
  dropped: string[];
  model: string;
  provider: string;
};

/**
 * Draft a proposal from field notes. The model's output is sanitized, stored as retained evidence
 * and returned as a draft. Nothing reaches the takeoff until a person accepts it.
 */
export async function draftTakeoffProposal(
  db: PrismaClient,
  options: { organizationId: string; takeoffId: string; actorId: string; notes: string },
): Promise<DraftProposalResult> {
  const notes = options.notes.trim();
  if (notes.length < 20) throw new TakeoffError("Add at least a sentence of walkthrough notes before asking for a draft.");
  if (notes.length > 12_000) throw new TakeoffError("Walkthrough notes are limited to 12,000 characters.");

  const record = await loadTakeoff(db, options.organizationId, options.takeoffId);
  const request = {
    takeoffName: record.name,
    propertyLabel: null,
    projectType: null,
    walkthroughNotes: record.walkthroughNotes ?? null,
    sourceNotes: notes,
    knownAreas: record.areas.map((area) => ({ name: area.name, roomType: area.roomType, mode: area.mode })),
    knownCounts: record.counts
      .filter((row) => decimalToNumber(row.quantity) > 0)
      .map((row) => ({ label: row.label, quantity: decimalToNumber(row.quantity) })),
  };

  const result = await callLLM(takeoffProposalPrompt(request), TAKEOFF_WORKFLOW_KEY, 2048, {
    containsClientData: true,
    organizationId: options.organizationId,
  });

  let parsed: ReturnType<typeof parseTakeoffProposal>;
  try {
    parsed = parseTakeoffProposal(result.text);
  } catch (error) {
    if (error instanceof TakeoffProposalError) throw new TakeoffError(error.message);
    throw error;
  }

  const proposal = await db.takeoffProposal.create({
    data: {
      takeoffId: record.id,
      status: "DRAFT",
      provider: result.provider,
      model: result.model,
      workflowKey: TAKEOFF_WORKFLOW_KEY,
      promptDigest: promptDigest(request),
      payload: parsed.content as unknown as Prisma.InputJsonValue,
      summary: parsed.content.summary || null,
      missingInformation: parsed.content.missingInformation as unknown as Prisma.InputJsonValue,
      areaCount: parsed.content.areas.length,
      scopeCount: parsed.content.scopeItems.length,
      createdById: options.actorId,
    },
  });

  return {
    proposalId: proposal.id,
    summary: parsed.content.summary,
    areas: parsed.content.areas.length,
    scopeItems: parsed.content.scopeItems.length,
    missingInformation: parsed.content.missingInformation,
    dropped: parsed.dropped,
    model: result.model,
    provider: result.provider,
  };
}

export type ProposalDecisionResult = {
  status: "ACCEPTED" | "REJECTED";
  areasAdded: number;
  countsApplied: number;
  scopeSelected: number;
  unresolved: number;
};

/**
 * Decide on a drafted proposal.
 *
 * Accepting writes the *stated* facts into the takeoff as AI-sourced rows, then recomputes the
 * derived quantities. Rejecting keeps the proposal as evidence of what was considered. Either way
 * the proposal itself is never rewritten, so the record always shows what was originally proposed.
 */
export async function decideTakeoffProposal(
  db: PrismaClient,
  options: {
    organizationId: string;
    takeoffId: string;
    proposalId: string;
    actorId: string;
    decision: "ACCEPT" | "REJECT";
  },
): Promise<ProposalDecisionResult> {
  const record = await loadTakeoff(db, options.organizationId, options.takeoffId);
  const proposal = record.proposals.find((entry) => entry.id === options.proposalId);
  if (!proposal) throw new TakeoffError("That proposal was not found on this takeoff.");
  if (proposal.status !== "DRAFT") throw new TakeoffError("That proposal has already been reviewed.");

  if (options.decision === "REJECT") {
    await db.takeoffProposal.update({
      where: { id: proposal.id },
      data: { status: "REJECTED", reviewedById: options.actorId, reviewedAt: new Date() },
    });
    return { status: "REJECTED", areasAdded: 0, countsApplied: 0, scopeSelected: 0, unresolved: 0 };
  }

  const payload = proposal.payload as unknown;
  const parsed = parseTakeoffProposal(JSON.stringify(payload));
  const now = new Date();
  const areasAdded = await db.$transaction(async (tx) => {
    const areaIdByName = new Map(record.areas.map((area) => [area.name.trim().toLowerCase(), area.id]));
    let added = 0;
    let sortOrder = record.areas.length;
    for (const area of parsed.content.areas) {
      const key = area.name.trim().toLowerCase();
      const existingId = areaIdByName.get(key);
      if (existingId) {
        if (area.confidence === "STATED") {
          await tx.takeoffArea.update({
            where: { id: existingId },
            data: {
              mode: area.mode,
              lengthIn: Math.round(area.lengthIn ?? 0),
              widthIn: Math.round(area.widthIn ?? 0),
              heightIn: Math.round(area.heightIn ?? record.defaultWallHeightIn),
              openings: area.openings as unknown as Prisma.InputJsonValue,
            },
          });
        }
        continue;
      }
      const created = await tx.takeoffArea.create({
        data: {
          takeoffId: record.id,
          name: area.name,
          roomType: area.roomType,
          mode: area.mode,
          lengthIn: Math.round(area.lengthIn ?? 0),
          widthIn: Math.round(area.widthIn ?? 0),
          heightIn: Math.round(area.heightIn ?? record.defaultWallHeightIn),
          openings: area.openings as unknown as Prisma.InputJsonValue,
          notes: area.notes || null,
          sortOrder: sortOrder++,
        },
      });
      areaIdByName.set(key, created.id);
      added += 1;
    }

    let countsApplied = 0;
    for (const entry of parsed.content.counts) {
      if (entry.quantity === null || entry.quantity <= 0) continue;
      const standard = standardCountByKey(entry.key);
      await tx.takeoffCount.upsert({
        where: { takeoffId_key: { takeoffId: record.id, key: entry.key } },
        create: {
          takeoffId: record.id,
          key: entry.key,
          label: standard?.label ?? entry.key,
          unit: standard?.unit ?? "each",
          category: standard?.category ?? "General",
          quantity: new Prisma.Decimal(entry.quantity),
          source: TakeoffSource.AI,
          basis: entry.basis || "Stated in walkthrough notes",
        },
        update: {
          quantity: new Prisma.Decimal(entry.quantity),
          source: TakeoffSource.AI,
          basis: entry.basis || "Stated in walkthrough notes",
        },
      });
      countsApplied += 1;
    }

    let scopeSelected = 0;
    for (const entry of parsed.content.scopeItems) {
      const item = scopeItemByKey(entry.itemKey);
      if (!item) continue;
      const areaId = entry.areaName ? areaIdByName.get(entry.areaName.trim().toLowerCase()) ?? null : null;
      const existing = record.scopeItems.find(
        (row) => row.itemKey === entry.itemKey && (row.areaId ?? null) === areaId,
      );
      if (existing) {
        await tx.takeoffScopeItem.update({
          where: { id: existing.id },
          data: {
            selected: true,
            source: existing.source === TakeoffSource.MANUAL ? TakeoffSource.MANUAL : TakeoffSource.AI,
            quantity: entry.quantity === null ? undefined : new Prisma.Decimal(entry.quantity),
            quantityBasis: entry.quantity === null ? undefined : entry.basis || "Stated in walkthrough notes",
            resolution: entry.quantity === null ? existing.resolution : "RESOLVED",
          },
        });
      } else {
        await tx.takeoffScopeItem.create({
          data: {
            takeoffId: record.id,
            areaId,
            itemKey: item.key,
            label: item.label,
            phase: item.phase,
            unit: item.unit,
            quantity: entry.quantity === null ? null : new Prisma.Decimal(entry.quantity),
            quantityBasis: entry.quantity === null ? null : entry.basis || "Stated in walkthrough notes",
            resolution: entry.quantity === null ? "UNRESOLVED" : "RESOLVED",
            selected: true,
            source: TakeoffSource.AI,
            sortOrder: 0,
          },
        });
      }
      scopeSelected += 1;
    }

    await tx.takeoffProposal.update({
      where: { id: proposal.id },
      data: { status: "ACCEPTED", reviewedById: options.actorId, reviewedAt: now },
    });
    return added;
  });

  const refreshed = await refreshScopeQuantities(db, options.organizationId, record.id);
  return {
    status: "ACCEPTED",
    areasAdded,
    countsApplied: parsed.content.counts.filter((entry) => (entry.quantity ?? 0) > 0).length,
    scopeSelected: parsed.content.scopeItems.length,
    unresolved: refreshed.unresolved,
  };
}

export type ApplyToQuoteResult = {
  quoteId: string;
  created: number;
  skipped: number;
  unpriced: number;
  totalTarget: number;
};

function tokenScore(scopeLabel: string, serviceName: string): number {
  const tokens = scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 3);
  const haystack = serviceName.toLowerCase();
  return tokens.reduce((score, token) => (haystack.includes(token) ? score + 1 : score), 0);
}

/**
 * Turn reviewed takeoff scope into client-facing estimate lines.
 *
 * Only scope a person has selected and that the takeoff can actually justify becomes a line, and
 * each line records the basis of its quantity. Where the cost catalog has a plausible rate for the
 * scope's trade, that rate is attached and flagged for a labor and material split; where it does
 * not, the line is created unpriced so nobody mistakes a guess for a quote.
 */
export async function applyTakeoffToQuote(
  db: PrismaClient,
  options: { organizationId: string; takeoffId: string; actorId: string },
): Promise<ApplyToQuoteResult> {
  const view = buildTakeoffView(await loadTakeoff(db, options.organizationId, options.takeoffId));
  const { record } = view;
  if (!record.quoteId) {
    throw new TakeoffError("Link this takeoff to a quote before sending scope to an estimate.");
  }

  const priced = view.scope.filter((line) => line.selected && line.quantity !== null && line.quantity > 0);
  if (!priced.length) {
    throw new TakeoffError("Select at least one scope item with a quantity before sending scope to an estimate.");
  }
  const unresolvedCount = view.scope.filter((line) => line.selected && line.needsQuantity).length;

  const marker = `[takeoff:${record.id}]`;
  return db.$transaction(async (tx) => {
    const quote = await tx.quote.findFirst({ where: { id: record.quoteId!, organizationId: options.organizationId } });
    if (!quote) throw new TakeoffError("The linked quote is not available to this company.");

    const catalog = await tx.costCatalogItem.findMany({ where: { organizationId: options.organizationId, active: true } });
    const existing = await tx.quoteLineItem.findMany({
      where: { quoteId: quote.id, internalNotes: { contains: marker } },
      select: { lineItemName: true, scopeArea: true },
    });
    const alreadyApplied = new Set(existing.map((line) => `${line.scopeArea}::${line.lineItemName}`));
    const maxSort = await tx.quoteLineItem.aggregate({ where: { quoteId: quote.id }, _max: { sortOrder: true } });
    let sortOrder = (maxSort._max.sortOrder ?? 0) + 1;

    let created = 0;
    let skipped = 0;
    let unpriced = 0;
    for (const line of priced) {
      const scopeArea = line.areaName ?? "Whole house";
      if (alreadyApplied.has(`${scopeArea}::${line.label}`)) {
        skipped += 1;
        continue;
      }
      const category = categoryForPhase(line.phase);
      const candidates = catalog.filter((item) => item.category === category);
      const match = candidates
        .map((item) => ({ item, score: tokenScore(line.label, item.serviceName) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.item.serviceName.localeCompare(b.item.serviceName))[0]?.item;
      if (!match) unpriced += 1;

      const input = {
        quantity: line.quantity as number,
        laborLow: match ? Number(match.flipsideLowCost) : 0,
        laborTarget: match ? Number(match.flipsideTargetCost) : 0,
        laborHigh: match ? Number(match.flipsideHighCost) : 0,
        materialLow: 0,
        materialTarget: 0,
        materialHigh: 0,
        subcontractorCost: 0,
        markupPercent: match ? Number(match.markup) : Number(quote.gcMarkup),
        riskFactor: match?.riskFactor ?? quote.riskLevel,
      };
      const totals = calculateLineItem(input);
      const pricingNote = match
        ? `Catalog rate applied from "${match.serviceName}". Catalog figures are an all-in planning rate: confirm the labor and material split before sending.`
        : `No cost catalog match for ${category}. Price this line before sending.`;

      await tx.quoteLineItem.create({
        data: {
          quoteId: quote.id,
          scopeArea,
          costCatalogItemId: match?.id ?? null,
          lineItemName: line.label,
          unitType: line.unit,
          ...input,
          totalLow: totals.totalLow,
          totalTarget: totals.totalTarget,
          totalHigh: totals.totalHigh,
          clientFacingDescription: line.label,
          internalNotes: `${marker} ${line.basis ?? "Quantity from takeoff"}. Phase: ${line.phase}. Quantity source: ${line.quantity === line.computedQuantity ? "takeoff calculation" : "manual entry"}. ${pricingNote}`,
          sortOrder: sortOrder++,
        },
      });
      created += 1;
    }

    const allLines = await tx.quoteLineItem.findMany({
      where: { quoteId: quote.id },
      select: { totalLow: true, totalTarget: true, totalHigh: true },
    });
    const totals = calculateQuoteTotals(
      allLines.map((line) => ({
        totalLow: Number(line.totalLow),
        totalTarget: Number(line.totalTarget),
        totalHigh: Number(line.totalHigh),
      })),
      Number(quote.gcMarkup),
      Number(quote.contingency),
      quote.finalQuoteAmount === null ? null : Number(quote.finalQuoteAmount),
    );
    await tx.quote.update({
      where: { id: quote.id },
      data: {
        totalLow: new Prisma.Decimal(totals.totalLow),
        totalTarget: new Prisma.Decimal(totals.totalTarget),
        totalHigh: new Prisma.Decimal(totals.totalHigh),
        quoteStatus: quote.quoteStatus === "INTAKE_NEEDED" || quote.quoteStatus === "SCOPE_DRAFT" ? "PRICING" : quote.quoteStatus,
      },
    });

    if (record.status !== TakeoffStatus.APPLIED) {
      await tx.takeoff.update({ where: { id: record.id }, data: { status: TakeoffStatus.APPLIED } });
    }
    await tx.auditEvent.create({
      data: {
        organizationId: options.organizationId,
        actorUserId: options.actorId,
        action: "TAKEOFF_APPLIED_TO_QUOTE",
        entityType: "Takeoff",
        entityId: record.id,
        metadata: {
          quoteId: quote.id,
          created,
          skipped,
          unpriced,
          unresolvedScope: unresolvedCount,
          automaticPricing: false,
        },
      },
    });

    return { quoteId: quote.id, created, skipped, unpriced, totalTarget: totals.totalTarget };
  });
}

export { AiRuntimeError };
