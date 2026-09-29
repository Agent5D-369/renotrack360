import { requireStaffPage } from "@/lib/staff-access";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { EmptyState, Panel } from "@/components/ui";
import { StatusPill } from "@/components/status-pill";
import { dateShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { takeoffInOrganization } from "@/lib/company-scope";

/**
 * The takeoff surface: one place where the measurements taken on site become the quantities an
 * estimate can be ordered from. Each takeoff belongs to a quote, and nothing on it is invented -
 * every quantity resolves to a measurement, a count or a proposal a person accepted.
 */
export default async function TakeoffIndexPage() {
  const actor = await requireStaffPage();
  const takeoffs = await prisma.takeoff.findMany({
    where: takeoffInOrganization(actor.organizationId),
    include: {
      quote: { select: { id: true, quoteName: true } },
      property: { select: { id: true, propertyAddress: true, city: true, state: true } },
      areas: { select: { id: true } },
      scopeItems: { select: { id: true, selected: true, quantity: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <>
      <PageHeader
        eyebrow="Estimating"
        title="Takeoffs and measuring"
        body="Record what the site actually measures, resolve the scope those measurements order, and send reviewed quantities to the estimate. Nothing here invents a number."
      />
      {takeoffs.length === 0 ? (
        <EmptyState
          title="No takeoffs yet"
          body="A takeoff is opened from the quote it measures, so the standard count sheet and scope start from the library rather than from memory."
          actionHref="/quotes"
          actionLabel="Open a quote to start"
        />
      ) : (
        <Panel className="p-5">
          <h2 className="font-semibold">Open takeoffs</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2">Takeoff</th>
                  <th>Quote</th>
                  <th>Property</th>
                  <th>Rooms</th>
                  <th>Selected scope</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {takeoffs.map((takeoff) => {
                  const selected = takeoff.scopeItems.filter((item) => item.selected);
                  const quantified = selected.filter((item) => item.quantity !== null).length;
                  return (
                    <tr key={takeoff.id} className="border-t border-border">
                      <td className="py-3 font-semibold">
                        <Link className="text-primary hover:underline" href={`/takeoff/${takeoff.id}`}>
                          {takeoff.name}
                        </Link>
                      </td>
                      <td>{takeoff.quote ? <Link className="text-primary hover:underline" href={`/quotes/${takeoff.quote.id}`}>{takeoff.quote.quoteName}</Link> : <span className="text-muted-foreground">Not linked</span>}</td>
                      <td>{takeoff.property ? `${takeoff.property.propertyAddress}, ${takeoff.property.city}` : <span className="text-muted-foreground">-</span>}</td>
                      <td>{takeoff.areas.length}</td>
                      <td>{selected.length ? `${selected.length} selected · ${quantified} with a quantity` : <span className="text-muted-foreground">None selected</span>}</td>
                      <td><StatusPill value={takeoff.status} /></td>
                      <td>{dateShort(takeoff.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
