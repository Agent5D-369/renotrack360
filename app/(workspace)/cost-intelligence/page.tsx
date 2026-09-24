import { requireStaffPage } from "@/lib/staff-access";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { recordVarianceReview } from "@/app/actions";
import { PageHeader } from "@/components/page-header";
import { Button, Panel } from "@/components/ui";
import { money } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { DEFAULT_ORG_ID } from "@/lib/constants";
import { varianceLearning } from "@/lib/variance-learning";

export default async function CostIntelligencePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const actor = await requireStaffPage();
  const query = await searchParams;
  const [assemblies, marketFactors, laborRates, allowances, vendorQuotes, actualCosts, learning] = await Promise.all([
    prisma.costAssembly.findMany({ include: { items: true }, orderBy: { assemblyName: "asc" } }),
    prisma.marketCostFactor.findMany({ orderBy: { marketName: "asc" } }),
    prisma.laborRate.findMany({ orderBy: { tradeName: "asc" } }),
    prisma.materialAllowance.findMany({ orderBy: { category: "asc" } }),
    prisma.vendorQuote.findMany({ orderBy: { quoteDate: "desc" }, take: 8 }),
    prisma.actualCost.findMany({ orderBy: { costDate: "desc" }, take: 8 }),
    varianceLearning(prisma, DEFAULT_ORG_ID)
  ]);

  return (
    <>
      <PageHeader title="Cost Intelligence" body="Documented source costs, assemblies, vendor quotes and actual project costs support Flipside estimating." />
      {query.error && <p role="alert" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm">{query.error}</p>}
      {query.flash && <p className="mb-4 rounded border border-green-300 bg-green-50 p-3 text-sm">{query.flash}</p>}
      {learning.length > 0 && <Panel className="mb-5 p-5">
        <h2 className="font-semibold">Cost learning - {learning.length} comparison{learning.length !== 1 ? "s" : ""} awaiting review</h2>
        <p className="mt-1 text-sm text-muted-foreground">Measured from completed jobs whose estimates and actual costs both exist. The arithmetic below is reproducible from the cited jobs, and nothing here reprices anything: recording a recommendation retains it for review, and a price only changes if a person deliberately writes a new pricing scenario.</p>
        <div className="mt-4 grid gap-3">{learning.map(candidate => <div key={candidate.key} className="rounded-md border border-border p-4">
          <p className="font-semibold">{candidate.statement}</p>
          <p className="mt-1 text-sm">{candidate.suggestion}{candidate.marketIndex?.note ? ` ${candidate.marketIndex.note}` : ""}</p>
          <p className="mt-2 text-xs text-muted-foreground">Band across the cited jobs: {candidate.band.low.toFixed(2)} - {candidate.band.target.toFixed(2)} - {candidate.band.high.toFixed(2)} (100 = the estimate held). Source jobs: {candidate.jobs.map(job => job.name).join(", ")}.</p>
          {actor.role !== "OWNER" ? <p className="mt-3 text-sm">The current owner must review a cost-learning recommendation.</p> : <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-primary">Review and retain this recommendation</summary>
            <form action={recordVarianceReview} className="mt-3 grid gap-3">
              <input type="hidden" name="requestId" value={randomUUID()} />
              <input type="hidden" name="key" value={candidate.key} />
              <label className="text-sm">Review reason<textarea name="reviewReason" required minLength={20} maxLength={2000} rows={3} placeholder="What you checked in the source jobs before retaining this recommendation" className="mt-1 w-full rounded-md border border-border bg-white px-3 py-2" /></label>
              <Button type="submit">Retain for review - changes no price</Button>
            </form></details>}
        </div>)}</div>
      </Panel>}
      <Panel className="mb-5 p-4">
        <h2 className="font-semibold">Gross-margin pricing scenarios</h2>
        <p className="mt-1 text-sm text-muted-foreground">Calculate risk-adjusted direct costs at Flipside's target margin and retain the assumptions. Existing estimates and the cost records below keep their recorded values.</p>
        <Link href="/cost-intelligence/scenarios" className="mt-3 inline-block font-semibold text-primary hover:underline">Open pricing scenarios →</Link>
        <Link href="/cost-intelligence/catalog" className="ml-5 mt-3 inline-block font-semibold text-primary hover:underline">Search imported cost and scope catalog →</Link>
        <Link href="/cost-intelligence/sources" className="ml-5 mt-3 inline-block font-semibold text-primary hover:underline">Dated cost sources →</Link>
      </Panel>
      <div className="grid gap-4 md:grid-cols-4">
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Assemblies</p><p className="text-3xl font-bold">{assemblies.length}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Markets</p><p className="text-3xl font-bold">{marketFactors.length}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Labor rates</p><p className="text-3xl font-bold">{laborRates.length}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Allowances</p><p className="text-3xl font-bold">{allowances.length}</p></Panel>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel className="p-5">
          <h3 className="text-lg font-bold">Assemblies</h3>
          <div className="mt-4 grid gap-3">
            {assemblies.map((assembly) => (
              <div key={assembly.id} className="rounded-md border border-border p-3">
                <p className="font-semibold">{assembly.assemblyName}</p>
                <p className="text-sm text-muted-foreground">{assembly.projectType} · {assembly.items.length} catalog items · {assembly.confidenceLevel}</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="p-5">
          <h3 className="text-lg font-bold">Recent actual costs</h3>
          <div className="mt-4 grid gap-3">
            {actualCosts.map((cost) => (
              <div key={cost.id} className="rounded-md border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{cost.description}</p>
                  <p className="font-bold">{money(cost.actualAmount)}</p>
                </div>
                <p className="text-sm text-muted-foreground">{cost.costType} · variance {money(cost.varianceAmount)}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel className="mt-5 p-5">
        <h3 className="text-lg font-bold">Recent vendor quotes</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {vendorQuotes.map((quote) => (
            <div key={quote.id} className="rounded-md border border-border p-3">
              <p className="font-semibold">{quote.vendorName}</p>
              <p className="text-sm text-muted-foreground">{money(quote.quotedAmount)} · {quote.confidenceLevel}</p>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
