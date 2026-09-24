import { randomUUID } from "node:crypto";
import { addFieldEvidence, captureOutOfScopeRequest, createFieldReport, recordWorkStepReview } from "@/app/actions";
import { fieldStepActions, type FieldDay } from "@/lib/field-day";

/**
 * The field path: one column, one action at a time, usable on a phone in a dusty room.
 *
 * Extracted so the crew's own surface (/my-day, no workspace navigation) and the staff view inside the
 * workspace render exactly the same path rather than two versions that drift.
 */
export function FieldPath({ day, isOwner, today, crewName, error, flash }: { day: FieldDay; isOwner: boolean; today: string; crewName: string; error?: string; flash?: string }) {
  return (
    <section data-field-path="phone">
      <h2 className="text-lg font-black">Today&apos;s work</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {day.totals.packages
          ? `${day.totals.packages} package${day.totals.packages === 1 ? "" : "s"} on ${day.totals.jobs} job${day.totals.jobs === 1 ? "" : "s"}. ${day.totals.workableSteps} step${day.totals.workableSteps === 1 ? "" : "s"} can be worked now.`
          : "No ordered work is mapped yet. Map a job's accepted scope to see its steps here."}
      </p>
      {error && <p role="alert" className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm">{error}</p>}
      {flash && <p className="mt-3 rounded border border-green-300 bg-green-50 p-3 text-sm">{flash}</p>}
      {day.totals.blockedSteps > 0 && <p className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
        {day.totals.blockedSteps} step{day.totals.blockedSteps === 1 ? "" : "s"} stopped on a problem. Resolve it and record the outcome.
      </p>}
      <div className="mt-4 grid gap-5">
        {day.jobs.map(job => job.packages.map(work => {
          const actions = work.nextStep ? fieldStepActions(work.nextStep, {isOwner}) : null;
          return <div key={work.packageId} className="rounded-xl border border-border bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{job.jobName}{work.address ? ` · ${work.address}` : ""}</p>
            <p className="mt-1 font-bold">{work.scopeTitle}</p>
            <p className="text-xs text-muted-foreground">{work.phase} · {work.acceptedSteps} of {work.totalSteps} steps accepted · {work.openHoldPoints} hold point{work.openHoldPoints === 1 ? "" : "s"} open</p>
            {work.nextStep ? <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Next: step {work.nextStep.position + 1}{work.nextStep.holdPoint ? " · hold point" : ""}</p>
              <p className="mt-1 text-base font-bold">{work.nextStep.title}</p>
              <p className="mt-1 text-sm">{work.nextStep.instructions}</p>
              <p className="mt-2 text-sm font-semibold">{work.nextStep.missing.length ? `Still needed: ${work.nextStep.missing.map(need => need.label).join(", ")}` : "All required proof is recorded."}</p>
              {work.nextStep.latestEvidence && <p className="mt-1 text-xs text-muted-foreground">Last recorded by {work.nextStep.latestEvidence.submittedByName} on {work.nextStep.latestEvidence.recordedAt.slice(0, 10)}.</p>}

              {actions?.canAddEvidence && <form action={addFieldEvidence.bind(null, work.packageId, work.nextStep.stepId)} className="mt-3 grid gap-3">
                <input type="hidden" name="requestId" value={randomUUID()} />
                <label className="text-sm font-semibold">What are you recording?<select name="requirementKey" required className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base">{work.nextStep.missing.map(need => <option key={need.key} value={need.key}>{need.label} · {need.kind.toLowerCase()}</option>)}</select></label>
                <label className="text-sm font-semibold">What did you do, measure or see?<textarea name="notes" required minLength={20} maxLength={5000} rows={3} className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" /></label>
                <label className="text-sm font-semibold">Photograph<input name="file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" /></label>
                <button type="submit" className="min-h-12 rounded-lg bg-primary px-4 text-base font-bold text-white">Record proof</button>
              </form>}

              {actions?.canRelease && <form action={recordWorkStepReview.bind(null, work.packageId, work.nextStep.stepId)} className="mt-3 grid gap-3">
                <input type="hidden" name="requestId" value={randomUUID()} />
                <input type="hidden" name="reviewedDigest" value={work.nextStep.reviewDigest} />
                <input type="hidden" name="outcome" value="ACCEPTED" />
                <label className="text-sm font-semibold">Why is this work accepted?<textarea name="reason" required minLength={20} maxLength={5000} rows={2} className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" /></label>
                <button type="submit" className="min-h-12 rounded-lg bg-green-700 px-4 text-base font-bold text-white">Accept and release this step</button>
              </form>}
              {work.nextStep.missing.length === 0 && !actions?.canRelease && <p className="mt-3 text-sm font-semibold">All required proof is recorded. Releasing is the recorded QC reviewer&apos;s decision.</p>}

              <form action={recordWorkStepReview.bind(null, work.packageId, work.nextStep.stepId)} className="mt-3 grid gap-3">
                <input type="hidden" name="requestId" value={randomUUID()} />
                <input type="hidden" name="reviewedDigest" value={work.nextStep.reviewDigest} />
                <input type="hidden" name="outcome" value="BLOCKED" />
                <label className="text-sm font-semibold">Found a problem?<textarea name="reason" required minLength={20} maxLength={5000} rows={2} placeholder="What you found, and what cannot proceed until it is resolved" className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" /></label>
                <button type="submit" className="min-h-12 rounded-lg border border-red-300 bg-red-50 px-4 text-base font-bold text-red-800">Stop this step and record the problem</button>
              </form>
            </div> : <p className="mt-3 rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
              {work.blockedSteps.length ? "This package is stopped where the problem was reported. Record the resolution above." : "No step is workable yet: an earlier hold point is still open."}
            </p>}

            <div className="mt-3 grid gap-4">
              <form action={captureOutOfScopeRequest} className="grid gap-2">
                <input type="hidden" name="jobId" value={job.jobId} />
                <input type="hidden" name="subject" value={`Field request: ${work.scopeTitle}`} />
                <label className="text-sm font-semibold">Need a client decision or see extra work?<textarea name="body" required minLength={5} maxLength={5000} rows={2} className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" placeholder="What was asked for, or what you found that is not in the scope" /></label>
                <button type="submit" className="min-h-12 rounded-lg border border-amber-300 bg-amber-50 px-4 text-base font-bold text-amber-900">Log it for pricing</button>
              </form>
              <form action={createFieldReport} className="grid gap-2">
                <input type="hidden" name="jobId" value={job.jobId} />
                <input type="hidden" name="crewSummary" value={crewName} />
                <input type="hidden" name="reportDate" value={today} />
                <input type="hidden" name="clientVisible" value="false" />
                <label className="text-sm font-semibold">Site note<textarea name="workCompleted" required minLength={3} maxLength={5000} rows={2} className="mt-1 block w-full rounded-md border border-border bg-white px-3 py-3 text-base" placeholder="What happened on site today" /></label>
                <button type="submit" className="min-h-12 rounded-lg border border-border bg-white px-4 text-base font-bold">Save the note</button>
              </form>
            </div>
          </div>;
        }))}
      </div>
    </section>
  );
}
