import { requireStaffPage } from "@/lib/staff-access";
import Link from "next/link";
import { DataTable } from "@/components/data-table";
import { StatusPill } from "@/components/status-pill";
import { profileScore } from "@/lib/calculations";
import { dateShort } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ProfileType, type Prisma } from "@prisma/client";
import { profileInOrganization, serviceTagInOrganization } from "@/lib/company-scope";

const KIND_FILTERS = [
  { label: "All contacts", kind: undefined, type: undefined },
  { label: "People", kind: "PERSON", type: undefined },
  { label: "Companies / Orgs", kind: "ORGANIZATION", type: undefined },
] as const;

const TYPE_FILTERS = [
  { label: "Clients", type: "CURRENT_CLIENT" },
  { label: "Vendors and subs", type: "VENDOR_SUBCONTRACTOR" },
  { label: "Austin roster", type: "AUSTIN" },
  { label: "Superintendents", type: "FIELD" },
  { label: "Trade applications", type: "APPLICANTS" },
  { label: "Realtors", type: "AGENT" },
  { label: "Investors", type: "INVESTOR" },
  { label: "Attorneys", type: "ATTORNEY" },
] as const;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; type?: string; trade?: string }>;
}) {
  const actor = await requireStaffPage();
  const { kind, type, trade } = await searchParams;

  const where: Prisma.ProfileWhereInput = {};
  if (kind) where.profileKind = kind as Prisma.ProfileWhereInput["profileKind"];
  if(type==="AUSTIN"){
    where.source="ATX archive 2026-12-30";
    if(trade) where.serviceTags={some:{serviceTag:serviceTagInOrganization(actor.organizationId,{name:trade})}};
  } else if(type==="FIELD"){
    where.source="Flipside trade application";
    where.OR=["Field superintendent","Backup field superintendent","Site supervision"].map(startsWith=>({notes:{startsWith}}));
  } else if (type === "APPLICANTS") {
    where.profileType="VENDOR_SUBCONTRACTOR";
    where.source="Flipside trade application";
  } else if(type==="SUBCONTRACTOR"||type==="VENDOR") where.profileType="VENDOR_SUBCONTRACTOR";
  else if(type==="CLIENT") where.profileType="CURRENT_CLIENT";
  else if(type==="REALTOR") where.profileType="AGENT";
  else if(type && Object.hasOwn(ProfileType,type)) where.profileType=type as ProfileType;

  const profiles = await prisma.profile.findMany({
    where: profileInOrganization(actor.organizationId, { AND: [where, {
      OR: [{ companyProfileId: null }, { companyProfile: { organizationId: actor.organizationId } }],
    }] }),
    include: { serviceTags: { where: { serviceTag: serviceTagInOrganization(actor.organizationId) }, include: { serviceTag: true } }, companyProfile: true },
    orderBy: { updatedAt: "desc" }
  });

  const tags=type==="AUSTIN"?await prisma.serviceTag.findMany({where:{organizationId:actor.organizationId,profiles:{some:{profile:{organizationId:actor.organizationId,source:"ATX archive 2026-12-30"}}}},orderBy:{name:"asc"}}):[];
  const activeKind = kind ?? "";
  const activeType = type ?? "";

  return (
    <div className="grid gap-4">
      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {KIND_FILTERS.map((f) => {
          const isActive = f.kind ? activeKind === f.kind : !activeKind && !activeType;
          const href = f.kind ? `/profiles?kind=${f.kind}` : "/profiles";
          return (
            <Link
              key={f.label}
              href={href}
              className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white text-foreground hover:bg-muted"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
        <span className="self-center text-muted-foreground text-xs px-1">|</span>
        {TYPE_FILTERS.map((f) => {
          const isActive = activeType === f.type;
          const href = `/profiles?type=${f.type}`;
          return (
            <Link
              key={f.label}
              href={href}
              className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white text-foreground hover:bg-muted"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {type==="AUSTIN"&&<form action="/profiles"><input type="hidden" name="type" value="AUSTIN"/><select aria-label="Trade" className="max-w-full border p-2" name="trade" defaultValue={trade}><option value="">All trades</option>{tags.map(t=><option key={t.id}>{t.name}</option>)}</select> <button className="border p-2">Filter {profiles.length} contacts</button><p>Historical leads only. Verify identity, availability and credentials before assigning work.</p></form>}
      <DataTable
        title={type==="AUSTIN"?"Austin trade research":type==="FIELD"?"Field superintendent applications":type==="APPLICANTS"?"Trade applications":type==="VENDOR_SUBCONTRACTOR"?"Vendors and subs":type ? `${type.charAt(0) + type.slice(1).toLowerCase().replace("_", " ")}s` : kind === "PERSON" ? "People" : kind === "ORGANIZATION" ? "Companies and Orgs" : "Contacts"}
        actionHref="/profiles/new"
        actionLabel="New contact"
        detailBasePath="/profiles"
        editBasePath="/profiles"
        rows={profiles}
        emptyTitle="No contacts match this filter"
        emptyBody="Try a different filter or add a new contact."
        emptyActionHref="/profiles/new"
        emptyActionLabel="Add contact"
        columns={[
          { header: "Name", cell: (row) => <span className="font-semibold">{row.profileName}</span> },
          { header: "Kind", cell: (row) => <StatusPill value={row.profileKind} /> },
          { header: "Type", cell: (row) => <StatusPill value={row.profileType} /> },
          { header: type==="AUSTIN"?"Evidence":"Company", cell: (row) => type==="AUSTIN"?row.notes?.split("\n")[0]:row.companyProfile?.profileName ?? row.companyName ?? "Independent" },
          { header: "Services", cell: (row) => row.source==="Flipside trade application" ? row.notes?.split("\n")[0] : row.serviceTags.slice(0, 3).map((tag) => tag.serviceTag.name).join(", ") || "-" },
          { header: type==="APPLICANTS"?"Onboarding":"Score", cell: (row) => type==="APPLICANTS"?<StatusPill value={row.vendorOnboardingStatus}/>:profileScore(row) },
          { header: "Next follow-up", cell: (row) => dateShort(row.nextFollowUp) }
        ]}
      />
    </div>
  );
}
