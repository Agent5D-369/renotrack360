import { requireStaffPage } from "@/lib/staff-access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button, Panel } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { dateShort, titleFromEnum } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { buildTakeoffView, loadTakeoff, TakeoffError } from "@/lib/takeoff/service";
import { applyTakeoffToQuoteAction, decideTakeoffProposalAction, draftTakeoffProposalAction } from "@/app/actions";

const field = "mt-1 w-full rounded-md border border-border bg-white px-3 py-2";

/**
 * One takeoff, reviewed by a person before anything is priced.
 *
 * The page shows the arithmetic the engine produced - the surfaces a tape measure gives, the
 * counts recorded on site, the quantities the scope resolves to and the materials those quantities
 * order - so the estimator can check every number rather than trust a total. A drafted proposal
 * reaches the takeoff only through the accept action, which is the permission check applied to the
 * one thing that can change what the estimate is built from.
 */
export default async function TakeoffDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const actor = await requireStaffPage();
  const { id } = await params;
  const query = await searchParams;

  let view: ReturnType<typeof buildTakeoffView>;
  try {
    view = buildTakeoffView(await loadTakeoff(prisma, actor.organizationId, id));
  } catch (error) {
    if (error instanceof TakeoffError) notFound();
    throw error;
  }
  const { record, rollup, scope } = view;
  const [quote, property, lead, job] = await Promise.all([
    record.quoteId ? prisma.quote.findFirst({ where: { id: record.quoteId, organizationId: actor.organizationId }, select: { id: true, quoteName: true } }) : null,
    record.propertyId ? prisma.property.findFirst({ where: { id: record.propertyId, organizationId: actor.organizationId }, select: { id: true, propertyAddress: true, city: true, state: true } }) : null,
    record.leadId ? prisma.lead.findFirst({ where: { id: record.leadId, organizationId: actor.organizationId }, select: { id: true, leadName: true } }) : null,
    record.jobId ? prisma.job.findFirst({ where: { id: record.jobId, organizationId: actor.organizationId }, select: { id: true, jobName: true } }) : null,
  ]);

  const selected = scope.filter((line) => line.selected);
  const selectedWithQuantity = selected.filter((line) => !line.needsQuantity);
  const unresolved = selected.filter((line) => line.needsQuantity);
  const context = [quote ? `Quote: ${quote.quoteName}` : null, property ? `${property.propertyAddress}, ${property.city}` : null, lead ? `Lead: ${lead.leadName}` : null, job ? `Job: ${job.jobName}` : null].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        eyebrow="Takeoff"
        title={record.name}
        body={context || "Not yet linked to a quote, property or job."}
        actionHref={quote ? `/quotes/${quote.id}` : undefined}
        actionLabel={quote ? "Open quote" : undefined}
      />
      <Link className="mb-4 inline-block text-sm font-semibold text-primary underline" href="/takeoff">← All takeoffs</Link>
      {query.error && <p role="alert" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm">{query.error}</p>}

      <div className="mb-5 grid gap-4 md:grid-cols-4">
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Status</p><div className="mt-2"><StatusPill value={record.status} /></div></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Rooms measured</p><p className="text-2xl font-bold">{rollup.totals.measuredAreaCount}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Selected scope</p><p className="text-2xl font-bold">{selected.length}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Still without a quantity</p><p className="text-2xl font-bold">{unresolved.length}</p></Panel>
      </div>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">What this takeoff can and cannot yet justify</h2>
        <p className="mt-2 text-sm">{selectedWithQuantity.length} of {selected.length} selected scope lines resolve to a quantity the takeoff can show. {unresolved.length ? `${unresolved.length} still need a measurement, a count or an accepted proposal before they can be ordered.` : "Every selected line has a quantity behind it."}</p>
        {rollup.warnings.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{rollup.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        {record.walkthroughNotes && <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">Walkthrough notes: {record.walkthroughNotes}</p>}
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Rooms and surfaces</h2>
        <p className="mt-1 text-sm text-muted-foreground">Floor, ceiling and wall figures come from the room's own measurements; openings reduce wall and baseboard only when they were marked as deducted.</p>
        {rollup.areas.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No rooms recorded yet.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr><th className="py-2">Room</th><th>Mode</th><th>Floor sq ft</th><th>Ceiling sq ft</th><th>Gross wall sq ft</th><th>Openings sq ft</th><th>Net wall sq ft</th><th>Baseboard ft</th><th>Doors / windows</th></tr>
              </thead>
              <tbody>
                {rollup.areas.map(({ area, measures }) => (
                  <tr key={area.id} className="border-t border-border">
                    <td className="py-3 font-semibold">{area.name}</td>
                    <td>{titleFromEnum(measures.mode)}</td>
                    <td>{measures.floorSqFt}</td>
                    <td>{measures.ceilingSqFt}</td>
                    <td>{measures.grossWallSqFt}</td>
                    <td>{measures.openingSqFt}</td>
                    <td>{measures.netWallSqFt}</td>
                    <td>{measures.baseboardLf}</td>
                    <td>{measures.doorCount} / {measures.windowCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Counted on site</h2>
        <p className="mt-1 text-sm text-muted-foreground">Counts are source facts - they are recorded, not derived - so a counted item carries its number into the scope below.</p>
        {rollup.counts.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No counts recorded yet.</p> : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {rollup.counts.map((line) => (
              <div key={line.key} className="rounded border border-border p-3 text-sm">
                <p className="font-semibold">{line.label}</p>
                <p className="text-muted-foreground">{line.quantity} {line.unit} · {line.category}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Scope and the quantity it orders</h2>
        <p className="mt-1 text-sm text-muted-foreground">Each line shows the number that will be priced and where it came from. A line a person entered a quantity against is never overwritten by the engine.</p>
        {scope.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No scope recorded yet.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr><th className="py-2">Scope item</th><th>Area</th><th>Phase</th><th>Quantity</th><th>Unit</th><th>Where the number came from</th><th>Source</th><th>Selected</th></tr>
              </thead>
              <tbody>
                {scope.map((line) => (
                  <tr key={line.id} className="border-t border-border">
                    <td className="py-3 font-semibold">{line.label}</td>
                    <td>{line.areaName ?? <span className="text-muted-foreground">Whole house</span>}</td>
                    <td>{line.phase}</td>
                    <td className="font-semibold">{line.needsQuantity ? <span className="text-amber-700">Needs a quantity</span> : Number(line.quantity)}</td>
                    <td>{line.unit}</td>
                    <td>{line.basis ?? <span className="text-muted-foreground">-</span>}</td>
                    <td>{titleFromEnum(line.source)}</td>
                    <td>{line.selected ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Materials and orderable quantities</h2>
        <p className="mt-1 text-sm text-muted-foreground">These are planning figures derived from the measurements above, and each names the factor behind it. They are review items, not a purchase order.</p>
        {rollup.materials.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing orderable yet - record a room measurement.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr><th className="py-2">Material</th><th>Quantity</th><th>Unit</th><th>Basis</th><th>Planning factor</th></tr>
              </thead>
              <tbody>
                {rollup.materials.map((line) => (
                  <tr key={line.key} className="border-t border-border">
                    <td className="py-3 font-semibold">{line.label}</td>
                    <td>{line.quantity}</td>
                    <td>{line.unit}</td>
                    <td>{line.basis}</td>
                    <td>{line.factorNotes.join(" ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Draft a proposal from walkthrough notes</h2>
        <p className="mt-1 text-sm text-muted-foreground">Add at least a sentence of what was observed. The draft is retained as evidence and changes nothing until it is accepted below. A model provider key is required for drafting; without one the takeoff is still fully usable by hand.</p>
        <form action={draftTakeoffProposalAction.bind(null, record.id)} className="mt-3 grid gap-3">
          <label className="text-sm">Walkthrough notes<textarea name="notes" required minLength={20} maxLength={12000} rows={4} className={field} placeholder="Rooms, sizes, what was found behind the surface, and what the client asked for." /></label>
          <Button type="submit">Draft proposal</Button>
        </form>
      </Panel>

      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Proposals</h2>
        <p className="mt-1 text-sm text-muted-foreground">A proposal never rewrites the takeoff on its own. Accepting writes its stated facts as AI-sourced rows and recomputes the quantities; rejecting keeps it as evidence of what was considered.</p>
        {record.proposals.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No proposals drafted yet.</p> : (
          <div className="mt-3 grid gap-4">
            {record.proposals.map((proposal) => (
              <div key={proposal.id} className="rounded border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{proposal.summary || "Proposal"}</p>
                  <StatusPill value={proposal.status} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {proposal.areaCount} area{proposal.areaCount === 1 ? "" : "s"} · {proposal.scopeCount} scope item{proposal.scopeCount === 1 ? "" : "s"}
                  {proposal.provider ? ` · ${proposal.provider}${proposal.model ? ` / ${proposal.model}` : ""}` : ""}
                  {` · drafted ${dateShort(proposal.createdAt)}`}
                  {proposal.reviewedAt ? ` · reviewed ${dateShort(proposal.reviewedAt)}` : ""}
                </p>
                {Array.isArray(proposal.missingInformation) && proposal.missingInformation.length > 0 && (
                  <div className="mt-2 text-sm">
                    <p className="font-semibold">Missing information the draft flagged</p>
                    <ul className="list-disc pl-5">{proposal.missingInformation.map((item, index) => <li key={index}>{String(item)}</li>)}</ul>
                  </div>
                )}
                {proposal.status === "DRAFT" && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                    <form action={decideTakeoffProposalAction.bind(null, record.id, proposal.id, "ACCEPT")}>
                      <Button type="submit">Accept into the takeoff</Button>
                    </form>
                    <form action={decideTakeoffProposalAction.bind(null, record.id, proposal.id, "REJECT")}>
                      <Button type="submit" variant="secondary">Reject and keep as evidence</Button>
                    </form>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="p-5">
        <h2 className="font-semibold">Send the reviewed scope to the estimate</h2>
        <p className="mt-1 text-sm text-muted-foreground">Only selected scope with a real quantity becomes a line, and each line records where its number came from. A line with no catalog rate is created unpriced so a guess is never mistaken for a quote.</p>
        {quote ? (
          <form action={applyTakeoffToQuoteAction.bind(null, record.id)} className="mt-3">
            <Button type="submit">Send {selectedWithQuantity.length} reviewed line{selectedWithQuantity.length === 1 ? "" : "s"} to {quote.quoteName}</Button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-amber-700">This takeoff is not linked to a quote yet, so its scope has nowhere to go. Open the quote it measures and start the takeoff from there.</p>
        )}
      </Panel>
    </>
  );
}
