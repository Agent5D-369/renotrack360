import { requireStaffPage } from "@/lib/staff-access";
import { PageHeader } from "@/components/page-header";
import { StatusPill } from "@/components/status-pill";
import { Panel } from "@/components/ui";
import { dateShort, money } from "@/lib/format";
import { prisma } from "@/lib/prisma";

import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supplierHistory, nextMilestones, purchasingHold, recordMilestone, materialReady } from "@/lib/procurement";
import { LEAD_TIME_BUFFER_DAYS } from "@/lib/selections";
import { jobReadiness } from "@/lib/readiness";

import { recordTrade } from "@/lib/trades";
import { permitAction, permitSteps } from "@/lib/permits";

async function updateReadiness(form: FormData) {
  "use server";
  const actor = await requireStaffPage();
  const f = (key: string) => String(form.get(key) ?? "").trim();
  const job = f("job");
  const ok = f("trade") ? await recordTrade(prisma, actor.id, job, f("trade"), Number(f("revision")),
    f("start"), f("digest"), f("decision") === "confirm", f("reference"))
    : await permitAction(prisma, actor.id, job, { id: f("permit"), revision: f("revision"), next: f("next"),
      name: f("name"), jurisdiction: f("jurisdiction"), evidence: f("reference"), number: f("number"), date: f("date") });
  revalidatePath("/selections");
  revalidatePath("/compliance");
  redirect("/selections?" + new URLSearchParams({ job, saved: ok ? "1" : "0" }));
}

const controls = "mt-3 flex flex-wrap gap-2 border-t pt-3 text-sm [&_input]:rounded [&_input]:border [&_input]:p-2 [&_button]:font-bold [&_button]:underline";
function Evidence() {
  return <input aria-label="Evidence reference" name="reference" placeholder="Evidence reference" required minLength={3} maxLength={500}/>;
}
async function save(form: FormData) {
  "use server";
  const actor = await requireStaffPage();
  const field = (name: string) => String(form.get(name) ?? "");
  const ok = await recordMilestone(prisma, actor.id, field("item"), field("revision"), field("step"), field("reference"));
  revalidatePath("/selections");
  redirect("/selections?" + new URLSearchParams({ job: field("job"), saved: ok ? "1" : "0" }));
}

export default async function SelectionsPage({ searchParams }: { searchParams: Promise<{ job?: string; saved?: string }> }) {
  const actor = await requireStaffPage();
  const { job, saved } = await searchParams;
  const jobs = await prisma.job.findMany({ where: { organizationId: actor.organizationId },
    select: { id: true, jobName: true }, orderBy: { jobName: "asc" } });
  const report = job && jobs.some(j => j.id === job) ? await jobReadiness(prisma, job, actor.organizationId) : null;
  const sheets = await prisma.selectionSheet.findMany({
    where: { job: { organizationId: actor.organizationId }, ...(report && { jobId: report.job.id }) },
    include: { job: true, clientProfile: true, items: { include: { options: true, approvals: true } } },
    orderBy: { updatedAt: "desc" }
  });
  const history = await supplierHistory(prisma, actor.organizationId);
  const allItems = sheets.flatMap((sheet) => sheet.items.map((item) => ({ ...item, sheet })));
  const overdue = allItems.filter((item) => item.requiredByDate && item.requiredByDate < new Date() && !["APPROVED", "ORDERED", "RECEIVED", "INSTALLED"].includes(item.decisionStatus)).length;
  const overAllowance = allItems.filter((item) => Number(item.priceVariance) > 0).length;
  const changeOrders = allItems.filter((item) => item.changeOrderNeeded).length;

  return (
    <>
      <PageHeader title="Selections" body="Client/contractor material selections, allowance tracking, lead times, approvals, procurement status, and change-order triggers." />
      <div className="grid gap-4 md:grid-cols-4">
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Sheets</p><p className="text-3xl font-bold">{sheets.length}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Decision overdue</p><p className="text-3xl font-bold">{overdue}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">Over allowance</p><p className="text-3xl font-bold">{overAllowance}</p></Panel>
        <Panel className="p-4"><p className="text-xs font-bold uppercase text-muted-foreground">CO needed</p><p className="text-3xl font-bold">{changeOrders}</p></Panel>
      </div>
      <Panel className="mt-5 p-5">
        <h2 className="text-lg font-bold">Construction readiness</h2>
        <form className="my-3 flex flex-wrap gap-3">
          <select className="max-w-full rounded border p-2" aria-label="Job" name="job" defaultValue={report?.job.id ?? ""}>
            <option value="">All jobs</option>
            {jobs.map(j => <option key={j.id} value={j.id}>{j.jobName}</option>)}
          </select>
          <button className="font-semibold underline">Review job</button>
        </form>
        {report && <>
          <p className="font-semibold">{report.canStart ? "Ready to start" : "Start on hold"} · {report.score.ready} of {report.score.total} checks ready</p>
          {report.items.map(check => <div key={check.key} className="mt-3 border-t pt-2 text-sm">
            <strong>{check.title} · {check.state.replaceAll("_", " ")}</strong>
            <p>{check.detail}</p>
          </div>)}
          <h3 className="mt-6 font-bold">Installer availability · {report.job.startDate ?? "Set the job start first"}</h3>
          <p className="text-sm">Record existing confirmations only. This does not authorize work.</p>
          {report.trades.map(t => <form key={t.id} action={updateReadiness} className={controls}>
            <p className="w-full">{t.title} · {t.area} · {t.installerName} · {t.confirmed ? "Confirmed" : "Pending"}</p>
            {t.lastReference && <p className="w-full">Last record for {t.lastStart.slice(0,10)} · {t.lastReference}</p>}
            <input type="hidden" name="job" value={report.job.id}/><input type="hidden" name="trade" value={t.id}/>
            <input type="hidden" name="revision" value={t.revision}/><input type="hidden" name="start" value={t.start}/>
            <input type="hidden" name="digest" value={t.digest}/>
            {t.start && <><Evidence/><button name="decision" value={t.confirmed ? "withdraw" : "confirm"}>{t.confirmed ? "Withdraw confirmation" : "Record confirmation"}</button></>}
          </form>)}
          <h3 className="mt-6 font-bold">Permits and inspections</h3>
          <p className="text-sm">Check structural and trade work, additions, historic and floodplain restrictions, HOA and right-of-way with the relevant authority. Record each determination separately.</p>
          <form action={updateReadiness} className={controls}>
            <input type="hidden" name="job" value={report.job.id}/>
            <input name="name" placeholder="Permit or review" aria-label="Permit or review" required/>
            <input name="jurisdiction" placeholder="Authority" aria-label="Authority" required/>
            <Evidence/><button name="next" value="NEEDS_REVIEW">Add review</button>
          </form>
          {report.permits.map(p => <form key={p.id} action={updateReadiness} className={controls}>
            <p className="w-full">{p.permitName} · {p.jurisdiction} · {p.permitNumber} · {p.status.replaceAll("_"," ")} {p.inspectionDate?.toISOString().slice(0,10)}</p>
            <input type="hidden" name="job" value={report.job.id}/><input type="hidden" name="permit" value={p.id}/>
            <input type="hidden" name="revision" value={p.updatedAt.toISOString()}/>
            <select name="next" aria-label="Next status">{permitSteps[p.status].map(step => <option key={step} value={step}>{step.replaceAll("_"," ")}</option>)}</select>
            {p.status === "SUBMITTED" && <input name="number" placeholder="Number for approval" aria-label="Permit number"/>}
            {permitSteps[p.status].includes("INSPECTION_SCHEDULED") && <label>Inspection date <input type="date" name="date"/></label>}
            <Evidence/><button>Record status</button>
          </form>)}
        </>}
      </Panel>
      <Panel className="mt-5 p-5">
        <h2 className="text-lg font-bold">Procurement</h2>
        <p className="text-sm">Record completed steps only. This does not send orders. Record inspection only after checking the full delivery.</p>
        {saved === "0" && <p role="alert">Step refused. Check the latest status, approval and reference.</p>}
        {saved === "1" && <p role="status">Step recorded.</p>}
        {!allItems.length && <p className="mt-3">No selection items recorded.</p>}
        {allItems.map(item => {
          const steps = nextMilestones(item);
          const option = item.options.find(o => o.id === item.selectedOptionId);
          const deadline = item.requiredByDate && new Date(item.requiredByDate.getTime() - (item.leadTimeDays + LEAD_TIME_BUFFER_DAYS) * 86400000);
          return <article key={item.id} className="mt-4 border-t pt-3 text-sm">
            <Link className="underline" href={"/selections?job=" + item.sheet.job.id}>{item.sheet.job.jobName}</Link>
            <h3 className="font-bold">{item.roomArea ?? item.category} · {item.itemName} · {option?.optionName ?? item.selectedSku ?? "No option recorded"}</h3>
            <p>{option?.vendor ?? item.selectedVendor ?? "Vendor unknown"} · Order by {deadline?.toISOString().slice(0,10) ?? "unknown"} · Needed {dateShort(item.requiredByDate)}</p>
            <p>{item.procurementStatus} · {purchasingHold(item) ?? (materialReady(item) ? "Cleared" : steps.length ? "Pending inspection" : "Review status")}</p>
            {steps.length > 0 && <form action={save} className="mt-2 flex flex-wrap gap-2">
              <input type="hidden" name="job" value={report?.job.id ?? ""}/>
              <input type="hidden" name="item" value={item.id}/>
              <input type="hidden" name="revision" value={item.updatedAt.toISOString()}/>
              <input className="min-w-0 grow rounded border p-2" name="reference" aria-label="Evidence reference" placeholder="Quote, order, inspection or issue reference" required minLength={3} maxLength={500}/>
              {steps.map(step => <button key={step} className="rounded border p-2 font-semibold" name="step" value={step}>Record {step.toLowerCase()}</button>)}
            </form>}
          </article>;
        })}
      </Panel>
      <Panel className="mt-5 p-5">
        <details>
          <summary className="cursor-pointer text-lg font-bold">Supplier history across jobs ({history.rows.length})</summary>
          <p className="mt-2 text-sm">Grouped by recorded supplier name. Counts cover distinct items and individual issue reports. Quote amounts may cover different scopes.</p>
          {history.unattributed > 0 && <p>{history.unattributed} events without a recorded supplier.</p>}
          {!history.rows.length && <p>No named quotes or purchasing records yet.</p>}
          {history.rows.map(s => <article key={s.name} className="mt-3 border-t pt-3 text-sm">
            <h3 className="font-bold">{s.name}</h3>
            <p>{s.orders} items ordered · {s.delivered} delivered · {s.issues} receiving issues</p>
            {s.quotes.map((q,i) => <p key={i}>Quoted {dateShort(q.quoteDate)} · {money(q.quotedAmount)} · {q.expiry} {q.expiresAt && dateShort(q.expiresAt)}</p>)}
          </article>)}
        </details>
      </Panel>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_380px]">
        <Panel className="p-5">
          <h3 className="text-lg font-bold">Selection sheets</h3>
          <div className="mt-4 grid gap-3">
            {sheets.map((sheet) => (
              <div key={sheet.id} className="rounded-md border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{sheet.sheetName}</p>
                  <StatusPill value={sheet.status} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{sheet.job.jobName} · {sheet.clientProfile?.profileName ?? "Client"} · due {dateShort(sheet.dueDate)}</p>
                <p className="mt-2 text-sm">{sheet.items.length} selection items</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="p-5">
          <h3 className="text-lg font-bold">Decision risks</h3>
          <div className="mt-4 grid gap-3">
            {allItems.slice(0, 10).map((item) => (
              <div key={item.id} className="rounded-md border border-border p-3">
                <p className="font-semibold">{item.itemName}</p>
                <p className="text-sm text-muted-foreground">{item.roomArea ?? item.category} · {item.decisionStatus} · needed {dateShort(item.requiredByDate)}</p>
                <p className="mt-1 text-sm">Allowance {money(item.allowanceAmount)} · variance {money(item.priceVariance)} · lead time {item.leadTimeDays} days</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
