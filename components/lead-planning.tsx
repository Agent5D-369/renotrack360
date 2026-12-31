import { prisma as db } from "@/lib/prisma";
import { requireStaff } from "@/lib/staff-access";
import { DEFAULT_ORG_ID } from "@/lib/constants";
import { base, dollars, passToken, slot, local } from "@/lib/planning";
import { revalidatePath } from "next/cache";
import { sendEmail } from "@/lib/email-sender";
import { getStripeClient } from "@/lib/stripe";
import { z } from "zod";
async function manage(id: string, data: FormData) {
  "use server";
  const actor = await requireStaff();
  if (actor.organizationId !== DEFAULT_ORG_ID) throw Error("Unavailable");
  const lead = await db.lead.findFirstOrThrow({
    where: { id, organizationId: actor.organizationId },
  });
  const get = (key: string) => String(data.get(key) ?? "").trim();
  const op = get("op");
  if (op === "create") {
    const kind = z.enum(["Owner", "Field", "Trade"]).parse(get("kind"));
    const scope = z.string().min(3).max(2000).parse(get("scope"));
    const slots =
      kind === "Owner"
        ? data.getAll("slot").map(String).filter(Boolean).map(slot)
        : [];
    const fee =
      kind === "Owner"
        ? z.coerce.number().int().min(0).max(10000).parse(get("fee")) * 100
        : 0;
    if (
      slots.length > 3 ||
      slots.some((s) => !s || Date.parse(s) <= Date.now()) ||
      new Set(slots).size !== slots.length
    )
      throw Error(
        "Choose distinct future times on the hour or half hour in Austin.",
      );
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM "Lead" WHERE id=${id} FOR UPDATE`;
      if (
        kind === "Owner" &&
        (await tx.planningPass.count({
          where: {
            leadId: id,
            kind,
            OR: [
              { closed: false, expires: { gt: new Date() } },
              ...(fee
                ? [
                    {
                      fee: { gt: 0 },
                      OR: [
                        { paid: { not: null } },
                        { checkout: { not: null } },
                      ],
                    },
                  ]
                : []),
            ],
          },
        }))
      )
        throw Error(
          "Close the previous owner invitation first. Only one assessment payment per lead.",
        );
      await tx.planningPass.create({
        data: {
          leadId: lead.id,
          scope,
          kind,
          fee,
          slots,
          createdBy: actor.id,
          expires: new Date(Date.now() + 14 * 86400000),
        },
      });
    });
  } else {
    const pass = await db.planningPass.findFirstOrThrow({
      where: { id: get("id"), leadId: id },
    });
    if (op === "close") {
      if (pass.checkout && !pass.paid) {
        const stripe = getStripeClient();
        if (!stripe) throw Error("Check payment status first.");
        const checkout = await stripe.checkout.sessions.retrieve(pass.checkout);
        if (checkout.status === "open")
          await stripe.checkout.sessions.expire(pass.checkout);
        if (checkout.status === "complete")
          throw Error("Reconcile payment first.");
      }
      await db.planningPass.update({
        where: { id: pass.id },
        data: { closed: true },
      });
    } else if (op === "send" && !pass.closed && pass.expires > new Date()) {
      const to = z.string().email().parse(get("email"));
      const result = await sendEmail({
        to,
        subject:
          "Flipside Renovations | " +
          (
            {
              Owner: "Plan your renovation",
              Field: "Site verification request",
              Trade: "Confirm pricing and availability",
            } as Record<string, string>
          )[pass.kind],
        text:
          "Review your private request from Flipside Renovations. Please keep this link private. It expires " +
          local(pass.expires) +
          ".\n" +
          base +
          "/portal/plan/" +
          passToken(pass.id) +
          "\nThis request does not authorize work.",
      });
      if (!result.sent)
        throw Error("Delivery failed. Check mail configuration.");
      await db.planningEntry.create({
        data: {
          passId: pass.id,
          kind: "sent",
          detail: "Sent to " + to + " by " + actor.id,
        },
      });
    } else if (op === "credit" && pass.paid && pass.fee > 0) {
      const accepted = await db.estimateAcceptance.findFirstOrThrow({
        where: {
          estimateId: get("estimate"),
          estimate: {
            quote: { leadId: id, organizationId: actor.organizationId },
          },
        },
        include: { estimate: true },
      });
      if (Number(accepted.estimate.total) * 100 < pass.fee)
        throw Error("Credit exceeds contract.");
      const stripe = getStripeClient();
      if (!stripe || !pass.checkout) throw Error("Verify payment.");
      const payment = await stripe.checkout.sessions.retrieve(pass.checkout, {
        expand: ["payment_intent.latest_charge"],
      });
      const pi = payment.payment_intent;
      const charge = typeof pi === "object" && pi ? pi.latest_charge : null;
      if (
        !charge ||
        typeof charge === "string" ||
        charge.refunded ||
        charge.amount_refunded ||
        charge.disputed ||
        !charge.paid ||
        charge.amount !== pass.fee
      )
        throw Error("Review payment status.");
      await db.planningPass.update({
        where: { id: pass.id, AND: [{ creditedTo: null }] },
        data: {
          creditedTo: accepted.estimateId,
          entries: {
            create: {
              kind: "credit",
              detail:
                dollars(pass.fee) +
                " credited to " +
                accepted.estimate.estimateNumber +
                " by " +
                actor.id,
            },
          },
        },
      });
    } else throw Error("Unavailable");
  }
  revalidatePath("/leads/" + id);
}
export async function LeadPlanning({ id, org }: { id: string; org: string }) {
  if (org !== DEFAULT_ORG_ID) return null;
  const passes = await db.planningPass.findMany({
    where: { leadId: id, lead: { organizationId: org } },
    include: { entries: true },
    orderBy: { createdAt: "desc" },
  });
  const accepted = await db.estimate.findMany({
    where: {
      quote: { leadId: id, organizationId: org },
      acceptance: { isNot: null },
    },
  });
  const action = manage.bind(null, id);
  return (
    <section className="prepStaff my-5 rounded-xl border bg-white p-5">
      <style>{`.prepStaff :is(input,select,textarea,button){border:1px solid #ccc;border-radius:6px;padding:9px;max-width:100%}.prepStaff label{display:grid;gap:4px}.prepStaff button{background:#172333;color:white}.prepStaff a{text-decoration:underline;overflow-wrap:anywhere}.prepStaff article{border-top:1px solid #ddd;margin-top:18px;padding-top:16px;overflow-wrap:anywhere}.prepStaff summary{cursor:pointer;font-weight:600}`}</style>
      <h2 className="text-xl font-semibold">Remote project planning</h2>
      <p className="mb-4 text-sm">
        Create a separate private invitation for each recipient. Review the
        scope before sending. Links expire in 14 days.
      </p>
      <details>
        <summary>New invitation</summary>
        <form action={action} className="my-4 grid gap-3">
          <label>
            Recipient
            <select name="kind">
              <option value="Owner">Homeowner</option>
              <option value="Field">Superintendent or backup</option>
              <option value="Trade">Trade pricing confirmation</option>
            </select>
          </label>
          <label>
            Scope visible to recipient
            <textarea
              name="scope"
              required
              minLength={3}
              maxLength={2000}
              placeholder="Rooms, work requested, exclusions, timing and access instructions"
            />
          </label>
          <details>
            <summary>Homeowner only · free consultation and $750 assessment by default</summary>
            <p>
              Optional 30-minute start times in Austin, on the hour or half
              hour. Arrange the meeting link after booking.
            </p>
            {[1, 2, 3].map((i) => (
              <label key={i}>
                Option {i}
                <input type="datetime-local" step="1800" name="slot" />
              </label>
            ))}
            <label>
              Assessment fee in whole USD · 0 disables checkout
              <input
                type="number"
                min="0"
                max="10000"
                defaultValue="750"
                name="fee"
              />
            </label>
          </details>
          <button name="op" value="create">
            Create private link
          </button>
        </form>
      </details>
      {passes.map((p) => (
        <article key={p.id}>
          <b>
            {p.kind} ·{" "}
            {p.closed
              ? "Closed"
              : p.expires < new Date()
                ? "Expired"
                : "Expires " + local(p.expires)}
          </b>
          <p className="whitespace-pre-wrap">{p.scope}</p>
          {p.booked && <p>Consultation booked {local(p.booked)}</p>}
          {p.entries.map((e) => (
            <p
              key={e.id}
              className="my-2 whitespace-pre-wrap rounded bg-stone-100 p-3"
            >
              {local(e.createdAt)} · {e.kind} ·{" "}
              {e.fileKey ? (
                <a href={"/api/files/planning/" + e.id}>Download {e.detail}</a>
              ) : (
                e.detail
              )}
            </p>
          ))}
          <form
            action={action}
            className="my-3 flex flex-wrap items-center gap-3"
          >
            <input type="hidden" name="id" value={p.id} />
            {!p.closed && p.expires > new Date() && (
              <>
                <a
                  href={"/portal/plan/" + passToken(p.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  View private link
                </a>
                <input
                  aria-label="Recipient email"
                  name="email"
                  type="email"
                  placeholder="Recipient email"
                  required
                />
                <button name="op" value="send">
                  Email invitation
                </button>
              </>
            )}
            {!p.closed && (
              <button name="op" value="close" formNoValidate>
                Revoke link
              </button>
            )}
          </form>
          {p.fee > 0 && (
            <p>
              {dollars(p.fee)} assessment ·{" "}
              {p.paid
                ? p.creditedTo
                  ? p.entries.some(e=>e.kind==="credit"&&e.detail.startsWith("Applied $"))?"Credit posted to invoice":"Credit reserved for signed proposal"
                  : "Paid. Applies to the first new invoice large enough to cover the fee."
                : "Payment pending"}
            </p>
          )}
          {p.paid && !p.creditedTo && accepted.length > 0 && (
            <form action={action}>
              <input type="hidden" name="id" value={p.id} />
              <select aria-label="Signed estimate" name="estimate">
                {accepted.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.estimateNumber}
                  </option>
                ))}
              </select>
              <button name="op" value="credit">
                Reserve credit for this proposal
              </button>
            </form>
          )}
          {accepted
            .filter((a) => a.id === p.creditedTo)
            .map((a) => (
              <p key={a.id}>
                {a.estimateNumber} after assessment credit, before other
                payments · {dollars(Math.round(Number(a.total) * 100) - p.fee)}
              </p>
            ))}
        </article>
      ))}
      <p className="mt-4">
        <a href="/estimates">Review estimates and request signatures</a>
      </p>
    </section>
  );
}
