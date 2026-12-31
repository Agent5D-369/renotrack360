import { createHmac } from "node:crypto";
import { prisma } from "./prisma";
import { DEFAULT_ORG_ID } from "./constants";
import type Stripe from "stripe";
import { inspectContent } from "./private-media";

export const base = "https://www.renotrack360.com";
export const checks = [
  "Verify room dimensions and openings against the plan",
  "Check access, utilities and protection",
  "Document visible damage and concealed-condition risks",
  "Identify permit and inspection dependencies",
  "Review trade handoffs and missing scope",
];
export const dollars = (c: number) =>
  (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const local = (d: Date) =>
  d.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Chicago",
  }) + " CT";
export function slot(value: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:(00|30)$/.test(value)) return "";
  const times = ["-05:00", "-06:00"]
    .map((zone) => new Date(value + zone))
    .filter(
      (d) =>
        Number.isFinite(+d) &&
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Chicago",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        })
          .format(d)
          .replace(" ", "T") === value,
    );
  return times.length === 1 ? times[0].toISOString() : "";
}
export function passToken(id: string) {
  const key = process.env.NEXTAUTH_SECRET;
  if (!key) throw Error("Missing signing key");
  return (
    id +
    "." +
    createHmac("sha256", key)
      .update("planning-v1:" + id)
      .digest("hex")
  );
}
export async function resolvePass(token: string) {
  if (!/^[a-z0-9]{20,35}\.[0-9a-f]{64}$/.test(token)) return null;
  const id = token.split(".")[0];
  if (passToken(id) !== token) return null;
  return prisma.planningPass.findFirst({
    where: {
      id,
      lead: { organizationId: DEFAULT_ORG_ID },
      closed: false,
      expires: { gt: new Date() },
    },
    include: {
      entries: {
        where: { kind: { notIn: ["sent", "credit"] } },
        select: { kind: true, detail: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}
export function evidenceType(data: Buffer, type: string) {
  if (data.length > 32 * 1024 * 1024) throw Error("Too large");
  if (
    data.length > 32 &&
    data.toString("ascii", 4, 8) === "ftyp" &&
    ["isom", "iso2", "mp41", "mp42", "avc1", "qt  ", "M4V "].includes(
      data.toString("ascii", 8, 12),
    ) &&
    ["video/mp4", "video/quicktime"].includes(type)
  )
    return type;
  return inspectContent(data, type);
}
export async function reconcile(session: Stripe.Checkout.Session) {
  const id = session.metadata?.planningPass;
  if (
    !id ||
    session.payment_status !== "paid" ||
    session.currency !== "usd" ||
    session.mode !== "payment" ||
    !session.amount_total
  )
    return;
  await prisma.planningPass.updateMany({
    where: {
      id,
      lead: { organizationId: DEFAULT_ORG_ID },
      checkout: session.id,
      fee: session.amount_total,
      paid: null,
    },
    data: { paid: new Date() },
  });
}
