import { requireStaffPage } from "@/lib/staff-access";
import Link from "next/link";
import { adoptReviewedWorkItem } from "@/app/actions";
import { workItemDigest } from "@/lib/work-item-pilot";
import { workItemLibrary } from "@/lib/work-items";
import { prisma } from "@/lib/prisma";
import { DEFAULT_ORG_ID } from "@/lib/constants";
import { PageHeader } from "@/components/page-header";
import { Panel, Button } from "@/components/ui";
import { WorkItemPlan } from "@/components/work-item-plan";

export default async function WorkItemsPage() {
  await requireStaffPage();
  const versions = await prisma.workItemVersion.findMany({ where: { organizationId: DEFAULT_ORG_ID }, orderBy: { createdAt: "desc" }, take: 30 });
  return <>
    <PageHeader title="Versioned work items" body="Retain the scope, sequence and evidence requirements used to plan a job. Each template carries the published source behind it and a basis for every cost component, so nothing an estimate is built from is a guess." />
    <Link href="/service-templates" className="mb-4 inline-block text-sm font-semibold text-primary">← Service template library</Link>
    <Panel className="mb-5 p-5"><h2 className="font-semibold">Retained versions</h2>{versions.length ? <ul className="mt-3 space-y-2">{versions.map(version => <li key={version.id}><Link className="text-sm font-semibold text-primary underline" href={`/service-templates/work-items/${version.id}`}>{version.name} · revision {version.revision}</Link></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No version adopted yet. Review the recommended pilot below.</p>}</Panel>
    <Panel className="mb-5 p-5"><h2 className="font-semibold">The library</h2><p className="mt-2 text-sm">An accepted estimate can only turn into ordered work where a definition genuinely covers the contract line, so the library is what stands between an estimate and a job that runs itself. {workItemLibrary.length} templates are authored: {workItemLibrary.map(item => item.identity.trade).join(", ")}. The lines the Crestview estimate still cannot map are named, line by line, on the estimate's own plan.</p></Panel>
    {workItemLibrary.map((item, index) => <section key={item.templateCode} className={index ? "mt-8" : ""}>
      <h2 className="mb-4 text-xl font-semibold">{index === 0 ? "Recommended pilot: " : ""}{item.name} <span className="text-sm font-normal text-muted-foreground">· {item.identity.trade} · {item.edition}</span></h2>
      <WorkItemPlan content={item} />
      <Panel className="mt-5 p-5"><form action={adoptReviewedWorkItem} className="grid gap-3">
        <input type="hidden" name="templateCode" value={item.templateCode} />
        <input type="hidden" name="reviewedDigest" value={workItemDigest(item)} />
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="planningAcknowledged" required className="mt-1" />I reviewed this internal planning template. Each job still requires its own site review, installer, inspection records, evidence and QC acceptance.</label>
        <Button type="submit">Adopt this planning version</Button>
      </form></Panel>
    </section>)}
  </>;
}
