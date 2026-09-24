import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { findFieldUser, findStaff } from "./staff-record";
import { redirect } from "next/navigation";
import { cache } from "react";

export class StaffAccessError extends Error {
  constructor() { super("An active Flipside owner or administrator membership is required."); }
}

export const currentStaff = cache(async () => {
  const session = await getServerSession(authOptions);
  return session?.user?.id ? findStaff({ id: session.user.id }) : null;
});

export async function requireStaff() {
  const staff = await currentStaff();
  if (!staff) throw new StaffAccessError();
  return staff;
}

export async function requireStaffPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login?error=AccessDenied");
  return staff;
}

export const currentFieldUser = cache(async () => {
  const session = await getServerSession(authOptions);
  return session?.user?.id ? findFieldUser({ id: session.user.id }) : null;
});

/** The field surface: management or the crew. Everything else in the workspace still demands management. */
export async function requireField() {
  const fieldUser = await currentFieldUser();
  if (!fieldUser) throw new StaffAccessError();
  return fieldUser;
}

export async function requireFieldPage() {
  const fieldUser = await currentFieldUser();
  if (!fieldUser) redirect("/login?error=AccessDenied");
  return fieldUser;
}

export async function staffApiDenial(): Promise<Response | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return Response.json({ error: "Authentication required" }, { status: 401 });
  if (!await findStaff({ id: session.user.id })) return Response.json({ error: "Staff access denied" }, { status: 403 });
  return null;
}
