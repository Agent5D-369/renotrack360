import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { resolvePass, checks, local, dollars, reconcile } from "@/lib/planning";
import { getStripeClient } from "@/lib/stripe";
export const metadata = {
  title: "Project planning | Flipside",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export const dynamic = "force-dynamic";
export default async function Plan({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { token } = await params;
  const p = await resolvePass(token);
  if (!p) notFound();
  const owner = p.kind === "Owner",
    field = p.kind === "Field";
  const action = "/api/portal/plan/" + token;
  if (p.checkout && !p.paid) {
    const stripe = getStripeClient();
    if (stripe)
      await stripe.checkout.sessions
        .retrieve(p.checkout)
        .then(reconcile)
        .catch(() => {});
    p.paid =
      (await prisma.planningPass.findUnique({ where: { id: p.id } }))?.paid ??
      null;
  }
  const busy = await prisma.planningPass.findMany({
    where: { booked: { in: p.slots.map((x) => new Date(x)) } },
    select: { booked: true },
  });
  const available = p.slots.filter(
    (s) =>
      Date.parse(s) > Date.now() &&
      !busy.some((b) => b.booked?.toISOString() === s),
  );
  return (
    <main className="min-h-screen bg-stone-100 pb-20 text-stone-900">
      <style>{`.prep{max-width:760px;margin:auto;padding:20px}.prep form,.prep section{background:white;margin:20px 0;padding:clamp(16px,4vw,32px);border:1px solid #deded7;border-radius:12px}.prep h2{font-weight:750;font-size:22px;margin-bottom:12px}.prep label{display:block;margin-top:16px;font-weight:600}.prep :is(input,textarea,select){display:block;width:100%;padding:12px;border:1px solid #999;border-radius:6px;margin-top:4px;font-weight:400}.prep button{margin-top:18px;background:#191919;color:#ffff26;font-weight:bold;border-radius:6px;padding:14px 20px}.prep p{overflow-wrap:anywhere;margin:.6rem 0}`}</style>
      <header className="bg-stone-950 text-white">
        <div className="prep">
          <b className="text-yellow-300">FLIPSIDE RENOVATIONS / AUSTIN</b>
          <h1 className="my-5 text-4xl font-bold">
            {owner
              ? "Plan your renovation"
              : field
                ? "Site verification"
                : "Confirm your price"}
          </h1>
          <p className="whitespace-pre-wrap">{p.scope}</p>
        </div>
      </header>
      <div className="prep">
        <p>
          Private invitation · Keep this link private. Expires{" "}
          {local(p.expires)}.
        </p>
        {(await searchParams).saved && p.entries.length > 0 ? (
          <p role="status" className="rounded bg-green-100 p-3">
            Saved to your project.
          </p>
        ) : null}
        {owner ? (
          <>
            {p.booked ? (
              <section>
                <h2>Consultation booked</h2>
                {local(p.booked)} · 30 minutes. Flipside will contact you with
                call details.
              </section>
            ) : p.slots.length ? (
              <form method="post" action={action}>
                <h2>Free video consultation</h2>
                {available.length ? (
                  <>
                    <label>
                      30 minutes · Austin time
                      <select name="slot" required defaultValue="">
                        <option value="">Choose a time</option>
                        {available.map((s) => (
                          <option key={s} value={s}>
                            {local(new Date(s))}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button name="action" value="book">
                      Book consultation
                    </button>
                  </>
                ) : (
                  <p>Contact Flipside for more times.</p>
                )}
              </form>
            ) : null}
            <form action={action} method="post">
              <h2>Measure one room at a time</h2>
              <p>
                Measure finished wall to wall, then floor to ceiling. Use
                decimal feet (8 ft 6 in = 8.5). Divide L-shaped rooms into
                rectangles. Skip inaccessible areas. We’ll verify measurements
                before pricing.
              </p>
              <label>
                Room or section
                <input
                  name="name"
                  maxLength={120}
                  required
                  placeholder="Kitchen"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                {["length", "width", "height"].map((k) => (
                  <label key={k} className="capitalize">
                    {k} (ft)
                    <input
                      name={k}
                      type="number"
                      step=".01"
                      min=".01"
                      max="500"
                      required
                    />
                  </label>
                ))}
              </div>
              <label>
                Doors, windows, conditions and desired changes
                <textarea name="notes" maxLength={2000} />
              </label>
              <button name="action" value="room">
                Save room
              </button>
            </form>
            <form method="post" encType="multipart/form-data" action={action}>
              <h2>Photos, videos and floor plans</h2>
              <p>
                Start with a wide view from each doorway. Avoid people, IDs,
                documents with personal details and security codes. Private
                project review only.
              </p>
              <label>
                JPG, PNG, WebP or PDF up to 10 MB. MP4 or MOV up to 32 MB.{" "}
                {12 - p.entries.filter((e) => e.kind === "file").length} uploads
                left.
                <input
                  type="file"
                  name="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/quicktime"
                  required
                />
              </label>
              <label>
                Room and view
                <input name="notes" maxLength={200} />
              </label>
              <button name="action" value="file">
                Upload privately
              </button>
            </form>
            {p.fee > 0 ? (
              <form action={action} method="post">
                <h2>On-site assessment · {dollars(p.fee)}</h2>
                {p.paid ? (
                  <p>
                    Paid.{" "}
                    {p.creditedTo
                      ? "Credit assigned to your accepted proposal."
                      : "Credit available toward this renovation contract."}
                  </p>
                ) : (
                  <>
                    <p>
                      This visit includes field measurements, a written scope and a preliminary renovation budget. We credit the full fee toward your renovation contract. Scheduling is arranged separately.
                    </p>
                    <button name="action" value="pay">
                      Continue to Stripe · {dollars(p.fee)}
                    </button>
                  </>
                )}
              </form>
            ) : null}
            {p.entries.length > 0 && (
              <section>
                <h2>Received</h2>
                {p.entries.map((e, i) => (
                  <p key={i}>{e.detail}</p>
                ))}
              </section>
            )}
          </>
        ) : p.entries.length ? (
          <section>
            <h2>Response recorded</h2>
            <p className="whitespace-pre-wrap">{p.entries[0].detail}</p>
          </section>
        ) : (
          <form method="post" action={action}>
            <p>
              This request does not authorize work or release an inspection
              hold.
            </p>
            <label>
              Your name and company
              <input required name="name" maxLength={120} />
            </label>
            {field ? (
              checks.map((c, i) => (
                <label key={c}>
                  {c}
                  <select required name={"c" + i} defaultValue="">
                    <option value="">Choose result</option>
                    <option>Checked</option>
                    <option>Hold</option>
                    <option>Not applicable</option>
                  </select>
                </label>
              ))
            ) : (
              <>
                <label>
                  Response
                  <select name="decision">
                    <option>Confirm</option>
                    <option>Decline</option>
                  </select>
                </label>
                <label>
                  Scope total (USD)
                  <input name="price" type="number" min=".01" step=".01" />
                </label>
                <label>
                  Price valid through
                  <input type="date" name="until" />
                </label>
              </>
            )}
            <label>
              {field
                ? "Verified dimensions, unresolved items and next steps"
                : "Availability, inclusions and exclusions or reason for declining"}
              <textarea name="notes" required maxLength={2000} />
            </label>
            <button name="action" value={field ? "verification" : "pricing"}>
              Submit response
            </button>
          </form>
        )}
        <a className="underline" href="tel:+17277553547">
          Call Flipside · (727) 755-3547
        </a>
      </div>
    </main>
  );
}
