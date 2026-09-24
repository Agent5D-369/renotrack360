import { requireFieldPage } from "@/lib/staff-access";
import { prisma } from "@/lib/prisma";
import { FieldPath } from "@/components/field-path";
import { assignedFieldWork } from "@/lib/field-day";

export const metadata = { title: "My Day - RenoTrack360" };

export default async function MyDayPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const fieldUser = await requireFieldPage();
  const query = await searchParams;
  const day = await assignedFieldWork(prisma, fieldUser.organizationId);
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <header className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">RenoTrack360 · field</p>
        <h1 className="text-2xl font-black">Hello {fieldUser.name ?? "there"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Record what you did, photograph it, and stop work when something is wrong. Everything here is one action.</p>
      </header>
      <FieldPath day={day} isOwner={fieldUser.role === "OWNER"} today={new Date().toISOString().slice(0, 10)} crewName={fieldUser.name ?? "Field"} error={query.error} flash={query.flash} />
    </main>
  );
}
