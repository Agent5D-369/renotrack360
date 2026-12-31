import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("private planning flow with isolated repository, no mail or payments", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "planning-"));
  process.env.PRIVATE_MEDIA_ROOT = root;
  process.env.NEXTAUTH_SECRET = "local-test-only";
  delete process.env.FLIPSIDE_INQUIRY_ALERT;
  delete process.env.RAILWAY_PROJECT_ID;
  const id = "c" + "x".repeat(24),
    time = new Date(Date.now() + 86400000).toISOString();
  const entries: { kind: string; detail: string }[] = [];
  const pass = {
    kind: "Owner",
    id,
    slots: [time],
    closed: false,
    expires: new Date(Date.now() + 86400000),
    entries,
  };
  let booking: Date | undefined;
  let payment: any;
  const db: any = {
    planningPass: {
      findFirst: async () => pass,
      findUniqueOrThrow: async () => pass,
      update: async ({ data }: any) => {
        booking = data.booked;
      },
      updateMany: async ({ where }: any) => {
        payment = where;
      },
    },
    planningEntry: { create: async ({ data }: any) => entries.push(data) },
    $queryRaw: async () => [],
    $transaction: async (fn: any) => fn(db),
  };
  (globalThis as any).prisma = db;
  const { passToken, base, reconcile } = await import("../lib/planning");
  const { POST } = await import("../app/api/portal/plan/[token]/route");
  const token = passToken(id);
  const send = async (
    action: string,
    values: Record<string, string | Blob>,
  ) => {
    const data = new FormData();
    data.set("action", action);
    for (const [k, v] of Object.entries(values)) data.set(k, v);
    const r = await POST(
      new Request(base + "/api/portal/plan/" + token, {
        method: "POST",
        headers: { origin: base, "Content-Length": "4096" },
        body: data,
      }),
      { params: Promise.resolve({ token }) },
    );
    return r.status;
  };
  try {
    assert.equal(
      await send("room", {
        name: "Kitchen",
        length: "10",
        width: "12",
        height: "9",
      }),
      303,
    );
    assert.match(entries[0].detail, /120.0 sq ft/);
    assert.equal(
      await send("file", {
        file: new Blob(["%PDF-1.4 TEST"], { type: "application/pdf" }),
      }),
      303,
    );
    assert.equal((await readdir(root)).length, 1);
    assert.equal(await send("book", { slot: "unlisted" }), 400);
    assert.equal(await send("book", { slot: time }), 303);
    assert.equal(booking?.toISOString(), time);
    assert.equal(await send("book", { slot: time }), 400);
    const bid = {
      decision: "Confirm",
      price: "1250",
      until: "2099-10-10",
      notes: "Includes materials",
      name: "Test crew",
    };
    assert.equal(await send("pricing", bid), 400);
    pass.kind = "Trade";
    assert.equal(await send("pricing", bid), 303);
    assert.equal(await send("pricing", bid), 400);
    pass.kind = "Field";
    assert.equal(
      await send("verification", {
        name: "Lead",
        notes: "Waiting",
        c0: "Checked",
        c1: "Checked",
        c2: "Hold",
        c3: "Checked",
        c4: "Not applicable",
      }),
      303,
    );
    assert.match(entries.at(-1)!.detail, /HOLD/);
    const session: any = {
      id: "test",
      metadata: { planningPass: id },
      mode: "payment",
      currency: "usd",
      amount_total: 75000,
      payment_status: "unpaid",
    };
    await reconcile(session);
    assert.equal(Boolean(payment), false);
    await reconcile({ ...session, payment_status: "paid" });
    assert.equal(payment.checkout, "test");
    assert.equal(payment.fee, 75000);
    assert.equal(payment.paid, null);
  } finally {
    for (const file of await readdir(root)) await unlink(path.join(root, file));
    await rmdir(root);
  }
});

