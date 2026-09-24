import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { assembleHomeRecord } from "@/lib/home-record";
import { ClientBrandHeader } from "@/components/client-brand-header";

export const metadata = { title: "Your Home Record - RenoTrack360" };

const stateLabel: Record<string, string> = { RECORDED: "Recorded", PARTIAL: "Partly recorded", NOT_RECORDED: "Not recorded yet" };

export default async function HomeRecordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const job = await prisma.job.findUnique({ where: { portalToken: token }, include: { organization: true } });
  if (!job) notFound();
  const record = await assembleHomeRecord(prisma, job.id);
  const org = job.organization;

  return (
    <div className="min-h-screen bg-slate-50" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      <ClientBrandHeader orgName={org.name ?? "RenoTrack360"} logoUrl={org.logoUrl} brandColor={org.brandColor} tagline={org.companyTagline} docLabel="Home Record" docNumber={job.jobName} />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
        <div>
          <h1 className="text-2xl font-black text-[#0f172a]">The record of your house</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {record.job.property ? `${record.job.property} · ` : ""}kept for {record.job.client ?? "the homeowner"}, assembled from the job&apos;s own records on {record.generatedAt.slice(0, 10)}.
          </p>
          <p className="mt-2 text-sm">
            <Link href={`/portal/${token}`} className="font-semibold text-primary underline">← Your project update</Link>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-white p-5">
          <h2 className="font-bold">What this record covers</h2>
          <p className="mt-2 text-sm">{record.coverage.orderedSteps} ordered work steps, {record.coverage.acceptedSteps} accepted and {record.coverage.openSteps} still open; {record.coverage.releasedHoldPoints} hold point{record.coverage.releasedHoldPoints === 1 ? "" : "s"} released and {record.coverage.openHoldPoints} open. {record.coverage.photographs} photographs and {record.coverage.retainedFiles} retained files.</p>
          <p className="mt-2 text-sm text-muted-foreground">{record.coverage.sectionsRecorded} sections are recorded, {record.coverage.sectionsPartial} are partly recorded, and {record.coverage.sectionsNotRecorded} have nothing recorded yet. A section with nothing recorded says so rather than looking complete.</p>
          <p className="mt-2 break-all text-xs text-muted-foreground">Record reference {record.digest.slice(0, 32)} - this changes whenever the record does, so you can tell a later copy apart from this one.</p>
        </div>

        {record.sections.map(section => <div key={section.key} className="rounded-xl border border-border bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-bold">{section.title}</h2>
            <p className="rounded bg-muted px-2 py-1 text-xs font-semibold">{stateLabel[section.state] ?? section.state}</p>
          </div>
          <p className="mt-2 text-sm">{section.summary}</p>
          {section.lines.length > 0 && <ul className="mt-3 space-y-2">{section.lines.map((line, index) => <li key={index} className="whitespace-pre-wrap text-sm leading-relaxed">{line}</li>)}</ul>}
        </div>)}

        <p className="pb-8 text-xs text-muted-foreground">
          This record is assembled from the job&apos;s own retained documents, photographs, approvals and cost records. It names who recorded each item and never states a warranty term, a selection or an inspection that the job does not actually hold.
        </p>
      </main>
    </div>
  );
}
