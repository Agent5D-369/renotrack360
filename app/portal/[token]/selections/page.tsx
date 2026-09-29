import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { clientSelectionView } from "@/lib/selections";
import { ClientSelectionForm } from "@/components/client-selection-form";
import { ClientBrandHeader } from "@/components/client-brand-header";

export const metadata = { title: "Your Selections - RenoTrack360" };

/**
 * The client's own selections, reached with the portal token that already opens their project.
 *
 * Everything here is what the office already knows: the allowance, the options and what each one does to the
 * budget. Nothing on this page prices anything - the client chooses among options the contractor set, or asks
 * for something else, and either way the decision is recorded against the job.
 */
export default async function PortalSelectionsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await clientSelectionView(prisma, token);
  if (!view) notFound();
  const job = await prisma.job.findUnique({ where: { portalToken: token },
    select: { organization: { select: { name: true, logoUrl: true, brandColor: true, companyTagline: true } } } });

  return (
    <>
      <ClientBrandHeader orgName={job?.organization?.name ?? "Your contractor"}
        logoUrl={job?.organization?.logoUrl} brandColor={job?.organization?.brandColor}
        tagline={job?.organization?.companyTagline} docLabel="Selections" />
      <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-[#0f172a]">Selections for {view.job.jobName}</h1>
      <p className="mt-2 text-sm text-slate-600">Choose from the options your contractor prepared, or ask for something else. Going over an allowance starts a change order for your approval before any work proceeds.</p>
      <Link href={`/portal/${token}`} className="mt-4 inline-block text-sm font-semibold text-[#183d29] underline">← Back to your project</Link>
      {view.sheets.length === 0 && <p className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">No selections have been sent to you yet.</p>}
      <div className="mt-6 grid gap-6">
        {view.sheets.map((sheet) => (
          <section key={sheet.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-[#0f172a]">{sheet.sheetName}{sheet.roomArea ? ` · ${sheet.roomArea}` : ""}</h2>
              <p className="text-sm text-slate-500">{sheet.undecided === 0 ? "Every item on this sheet is decided" : `${sheet.undecided} still to decide`}{sheet.dueDate ? ` · needed by ${sheet.dueDate}` : ""}</p>
            </div>
            <div className="mt-4 grid gap-5">
              {sheet.items.map((item) => (
                <div key={item.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-semibold text-[#0f172a]">{item.itemName}</h3>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.category}</p>
                  </div>
                  <div className="mt-3"><ClientSelectionForm token={token} item={item} /></div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      </main>
    </>
  );
}
