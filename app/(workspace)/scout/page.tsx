import Link from "next/link";
import { requireStaffPage } from "@/lib/staff-access";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { scoutBriefing } from "@/lib/scout";

export const metadata = { title: "Scout - RenoTrack360" };

/**
 * Scout, as far as it can honestly go without a model: the questions answered from the company's own
 * records, with the records named, and nothing invented when they hold no answer. The page writes
 * nothing, and it cannot change a price, a scope or a promise - there is no code here that could.
 */
export default async function ScoutPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireStaffPage();
  const query = await searchParams;
  const jobId = query.jobId;
  const job = jobId ? await prisma.job.findFirst({ where: { id: jobId }, select: { id: true, jobName: true } }) : null;
  const answers = await scoutBriefing(prisma, { jobId: job?.id });
  return (
    <>
      <PageHeader title="Scout" body="Answers read from the company's own records, with the records named. Nothing here changes a price, a scope or a promise." />
      <Panel className="mb-5 p-5">
        <h2 className="font-semibold">About this surface</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          These are fixed questions answered from Flipside&apos;s own job records, field evidence, memory and cost learning. Where the records hold no answer it says so rather than improvising one, and every answer names where it came from. Drafting and reasoning over these answers need a model provider, which is not configured yet - so this is Scout&apos;s retrieval half, deliberately without the model.
        </p>
        <p className="mt-2 text-sm">
          {job ? <>Reading for <strong>{job.jobName}</strong> · <Link href="/scout" className="font-semibold text-primary underline">company-wide instead</Link></> : <Link href="/jobs" className="font-semibold text-primary underline">Open a job and return with ?jobId= to read one job&apos;s answers</Link>}
        </p>
      </Panel>
      <div className="grid gap-4">
        {answers.map(answer => <Panel key={answer.question} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-semibold">{answer.title}</h2>
            <p className="rounded bg-muted px-2 py-1 text-xs font-semibold">{answer.state === "ANSWERED" ? "From the records" : answer.state === "NOTHING_RECORDED" ? "Nothing recorded" : "Needs a subject"}</p>
          </div>
          <p className="mt-2 text-sm">{answer.answer}</p>
          {answer.points.length > 0 && <ul className="mt-3 grid gap-2 text-sm">{answer.points.map((point, index) => <li key={index} className="rounded border border-border p-3">{point}</li>)}</ul>}
          {answer.sources.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{answer.sources.length} record{answer.sources.length === 1 ? "" : "s"} behind this answer: {answer.sources.slice(0, 6).map(source => `${source.type.toLowerCase().replaceAll("_", " ")} ${source.label}`).join(" · ")}{answer.sources.length > 6 ? ` · and ${answer.sources.length - 6} more` : ""}</p>}
        </Panel>)}
      </div>
    </>
  );
}
