import { test } from "node:test";
import assert from "node:assert/strict";
import { slot, passToken, resolvePass, evidenceType } from "../lib/planning";
test("Austin time including ambiguous and nonexistent DST slots", () => {
  assert.equal(slot("2027-01-13T10:30"), "2027-01-13T16:30:00.000Z");
  assert.equal(slot("2027-07-13T10:30"), "2027-07-13T15:30:00.000Z");
  for (const s of [
    "2027-03-14T02:30",
    "2027-11-07T01:00",
    "2027-05-05T10:15",
    "bogus",
  ])
    assert.equal(slot(s), "");
});
test("tampered private link rejected before database access", async () => {
  process.env.NEXTAUTH_SECRET = "test-only";
  const id = "c" + "x".repeat(24);
  assert.equal(
    await resolvePass(passToken(id).replace(id, "c" + "y".repeat(24))),
    null,
  );
});
test("evidence type and size checks", () => {
  assert.throws(() => evidenceType(Buffer.from("hello"), "application/pdf"));
  assert.throws(() => evidenceType(Buffer.alloc(33554433), "video/mp4"));
  assert.equal(
    evidenceType(Buffer.from("%PDF-1.4 test"), "application/pdf"),
    "application/pdf",
  );
});
