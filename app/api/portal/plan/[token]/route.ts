import { prisma as db } from "@/lib/prisma";
import { base, checks, evidenceType, resolvePass, local } from "@/lib/planning";
import { storageRoot } from "@/lib/private-media";
import { writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { getStripeClient } from "@/lib/stripe";
import { sendEmail } from "@/lib/email-sender";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const fail = (text = "Check your entries and try again.") =>
    new Response(text, { status: 400 });
  if (
    req.headers.get("origin") !== base &&
    !(
      process.env.NODE_ENV !== "production" &&
      req.headers.get("origin") === new URL(req.url).origin
    )
  )
    return fail();
  if (Number(req.headers.get("content-length") ?? Infinity) > 34 * 1024 * 1024)
    return fail("Maximum video size is 32 MB.");
  const p = await resolvePass(token);
  if (!p) return fail("This invitation is unavailable.");
  const data = await req.formData().catch(() => null);
  if (!data) return fail();
  const val = (key: string) => String(data.get(key) ?? "").trim();
  const kind = val("action"),
    detail = val("notes"),
    name = val("name");
  const back = base + "/portal/plan/" + token;
  const redirect = (url: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: url,
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
      },
    });
  if (detail.length > 2000 || name.length > 120) return fail();
  if (kind === "pay" && p.kind === "Owner" && p.fee > 0 && !p.paid) {
    const stripe = getStripeClient();
    if (!stripe) return fail("Checkout unavailable. Contact Flipside.");
    let session = p.checkout
      ? await stripe.checkout.sessions.retrieve(p.checkout)
      : null;
    if (session?.status === "complete") return redirect(back);
    if (!session || session.status === "expired") {
      session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          payment_method_types: ["card"],
          metadata: { planningPass: p.id },
          line_items: [
            {
              price_data: {
                currency: "usd",
                unit_amount: p.fee,
                product_data: {
                  name: "Flipside on-site renovation assessment",
                },
              },
              quantity: 1,
            },
          ],
          success_url: back,
          cancel_url: back,
        },
        {
          idempotencyKey: "assessment-" + p.id + "-" + (p.checkout ?? "first"),
        },
      );
      const changed = await db.planningPass.updateMany({
        where: { id: p.id, checkout: p.checkout, closed: false, paid: null },
        data: { checkout: session.id },
      });
      if (!changed.count) return redirect(back);
    }
    return session.url ? redirect(session.url) : redirect(back);
  }
  let text = "",
    mime: string | null = null,
    key: string | null = null,
    stored = "";
  if (kind === "book" && p.kind === "Owner") {
    const time = val("slot");
    if (!p.slots.includes(time) || Date.parse(time) <= Date.now())
      return fail();
    text = local(new Date(time));
  } else if (kind === "room" && p.kind === "Owner") {
    const dims = ["length", "width", "height"].map((k) => Number(val(k)));
    if (!name || dims.some((n) => !Number.isFinite(n) || n <= 0 || n > 500))
      return fail();
    text =
      name +
      " | " +
      dims.join(" × ") +
      " ft (L × W × H) | " +
      (dims[0] * dims[1]).toFixed(1) +
      " sq ft floor. " +
      detail;
  } else if (kind === "file" && p.kind === "Owner") {
    const file = data.get("file");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 33554432 ||
      p.entries.filter((e) => e.kind === "file").length >= 12
    )
      return fail("Check file size and upload count.");
    const bytes = Buffer.from(await file.arrayBuffer());
    try {
      mime = evidenceType(bytes, file.type);
    } catch {
      return fail(
        "Use JPG, PNG, WebP or PDF up to 10 MB, or MP4/MOV up to 32 MB.",
      );
    }
    key = randomUUID();
    stored = path.join(await storageRoot(), key);
    await writeFile(stored, bytes, { flag: "wx", mode: 0o600 });
    text = file.name.slice(0, 140) + " | " + detail;
  } else if (kind === "verification" && p.kind === "Field" && name && detail) {
    const results = checks.map((_, i) => val("c" + i));
    if (results.some((s) => !["Checked", "Hold", "Not applicable"].includes(s)))
      return fail();
    text =
      (results.includes("Hold") ? "HOLD" : "Review required") +
      " | " +
      name +
      "\n" +
      checks.map((c, i) => c + " — " + results[i]).join("\n") +
      "\n" +
      detail;
  } else if (kind === "pricing" && p.kind === "Trade" && name && detail) {
    const price = val("price"),
      until = val("until");
    if (val("decision") === "Decline") text = name + " declined. " + detail;
    else if (
      val("decision") === "Confirm" &&
      /^\d{1,8}(\.\d{1,2})?$/.test(price) &&
      Number(price) > 0 &&
      /^\d{4}-\d\d-\d\d$/.test(until) &&
      Date.parse(until + "T23:59:59-05:00") > Date.now()
    )
      text =
        name + " confirmed $" + price + " through " + until + ". " + detail;
    else return fail("Include a positive price and validity date or decline.");
  } else return fail();
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS lock FROM "PlanningPass" WHERE id=${p.id} FOR UPDATE`;
      const fresh = await tx.planningPass.findUniqueOrThrow({
        where: { id: p.id },
        include: { entries: true },
      });
      if (
        fresh.closed ||
        fresh.expires <= new Date() ||
        fresh.entries.filter((e) => e.kind !== "sent").length >= 64 ||
        (kind === "file" &&
          fresh.entries.filter((e) => e.kind === "file").length >= 12)
      )
        throw Error();
      if (kind === "book" || kind === "pricing" || kind === "verification") {
        if (fresh.entries.some((e) => e.kind === kind)) throw Error();
        if (kind === "book")
          await tx.planningPass.update({
            where: { id: p.id },
            data: { booked: new Date(val("slot")) },
          });
      }
      await tx.planningEntry.create({
        data: { passId: p.id, kind, detail: text, mime, fileKey: key },
      });
    });
  } catch {
    if (stored) await unlink(stored).catch(() => {});
    return fail(
      "Could not save. This time or invitation may no longer be available. Refresh the page.",
    );
  }
  const to = process.env.FLIPSIDE_INQUIRY_ALERT;
  if (to && ["book", "pricing", "verification"].includes(kind))
    await sendEmail({
      to,
      subject: "Flipside planning update: " + kind,
      text: base + "/leads/" + p.leadId,
    }).catch(() => {});
  return redirect(back + "?saved=1");
}
