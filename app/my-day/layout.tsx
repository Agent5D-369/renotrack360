import { redirect } from "next/navigation";
import { currentFieldUser } from "@/lib/staff-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * The crew's surface, deliberately outside the workspace shell: no CRM, no estimating, no money, no
 * client capability - just the work in front of them. Management can open it too.
 */
export default async function MyDayLayout({ children }: { children: React.ReactNode }) {
  const fieldUser = await currentFieldUser();
  if (!fieldUser) redirect("/login?error=AccessDenied");
  return <div className="min-h-screen bg-slate-50">{children}</div>;
}
