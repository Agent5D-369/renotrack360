import { Prisma, type PrismaClient } from "@prisma/client";
import { findStaffRecord } from "./staff-record";
import { scopeContentSchema } from "./work-package";

export async function tradeRoster(db: Prisma.TransactionClient, organizationId: string, jobId: string) {
  const job = await db.job.findFirst({ where: { id: jobId, organizationId },
    select: { startDate: true, scopeItems: { where: { organizationId, workPackage: { isNot: null } },
      select: { id: true, content: true, inputDigest: true }, orderBy: { id: "asc" } } } });
  if (!job) return [];
  const records = await db.auditEvent.findMany({ where: { organizationId, action: "TRADE_AVAILABILITY",
    entityType: "ScopeItem", entityId: { in: job.scopeItems.map(s => s.id) } } });
  return job.scopeItems.flatMap(scope => {
    const parsed = scopeContentSchema.safeParse(scope.content);
    if (!parsed.success) return [];
    const { installerName, title, area } = parsed.data;
    const start = job.startDate?.toISOString() ?? "";
    const history = records.filter(e => e.entityId === scope.id);
    const revision = history.length;
    const latest = history.find(e => e.id === tradeKey(scope.id, revision));
    const data = latest?.metadata as Prisma.JsonObject | undefined;
    const confirmed = !!start && data?.start === start && data?.digest === scope.inputDigest &&
      data?.installerName === installerName && data?.confirmed === true;
    return [{ id: scope.id, title, area, installerName, start, digest: scope.inputDigest,
      revision, confirmed, lastReference: String(data?.reference ?? ""), lastStart: String(data?.start ?? "") }];
  });
}

const tradeKey = (id: string, revision: number) => "trade:" + id + ":" + revision;

export async function recordTrade(db: PrismaClient, actor: string, jobId: string, scopeId: string,
  revision: number, start: string, digest: string, confirmed: boolean, reference: string) {
  if (!start || reference.trim().length < 3 || reference.length > 500) return false;
  return db.$transaction(async tx => {
    const staff = await findStaffRecord(tx, { id: actor });
    if (!staff) return false;
    const trade = (await tradeRoster(tx, staff.organizationId, jobId)).find(t => t.id === scopeId);
    if (!trade || trade.revision !== revision || trade.start !== start ||
      trade.digest !== digest || trade.confirmed === confirmed) return false;
    // One immutable event per revision, including when two forms race.
    const result = await tx.auditEvent.createMany({ skipDuplicates: true, data: [{
      id: tradeKey(scopeId, revision + 1), actorUserId: actor, organizationId: staff.organizationId,
      entityType: "ScopeItem", entityId: scopeId, action: "TRADE_AVAILABILITY",
      metadata: { jobId, installerName: trade.installerName, start, digest, confirmed, reference: reference.trim() }
    }] });
    return result.count === 1;
  });
}
