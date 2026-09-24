import { DEFAULT_ORG_ID } from "./constants";

type StaffUser = { id: string; email: string | null; organizationId: string | null; role: string };
type StaffMembership = { userId: string; organizationId: string; role: string; status: string };
const managementRoles = new Set(["OWNER", "ADMIN"]);
/**
 * The field role. A crew membership may record what happened on site and nothing else: it is checked by
 * the field actions and by private media written against a job, never by the financial or client
 * surfaces, which keep demanding management roles. Widening `hasStaffAccess` instead would have handed
 * the whole workspace, including money and client capability, to the crew.
 */
const fieldRoles = new Set(["OWNER", "ADMIN", "FIELD_CREW"]);

function activeMembership(user: StaffUser | null, membership: StaffMembership | null, env: Readonly<Record<string, string | undefined>>) {
  if (!user || !membership || !user.email) return false;
  const demoEmails = ["demo@renotrack360.com", env.DEMO_USER_EMAIL?.toLowerCase()].filter(Boolean);
  if (demoEmails.includes(user.email.toLowerCase())) return false;
  return user.organizationId === DEFAULT_ORG_ID
    && membership.organizationId === DEFAULT_ORG_ID
    && membership.userId === user.id
    && membership.status === "ACTIVE";
}

/** May this membership work the field record - recording evidence, notes and problems against a job? */
export function hasFieldAccess(user: StaffUser | null, membership: StaffMembership | null,
  env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return activeMembership(user, membership, env) && fieldRoles.has(user!.role) && fieldRoles.has(membership!.role);
}

/** Membership is the authority. A user row or a previously issued JWT is not a grant. */
export function hasStaffAccess(user: StaffUser | null, membership: StaffMembership | null,
  env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return activeMembership(user, membership, env) && managementRoles.has(user!.role) && managementRoles.has(membership!.role);
}
