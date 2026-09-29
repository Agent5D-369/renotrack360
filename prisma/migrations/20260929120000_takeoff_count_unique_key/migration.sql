-- The takeoff engine upserts a counted item by (takeoffId, key), which is the uniqueness the
-- Prisma schema declares with @@unique([takeoffId, key]). The original migration created a plain
-- index instead, so the very first time the accept-proposal action became reachable from the app
-- it failed with "there is no unique or exclusion constraint matching the ON CONFLICT
-- specification". This replaces the index with the constraint the schema has always described.
-- Nothing else in the takeoff tables drifted (checked with `prisma migrate diff`).

-- Safety net: if any duplicate (takeoffId, key) pair somehow exists, keep the most recently
-- updated row so the unique index can be created. The engine seeds one row per key, so this
-- deletes nothing in practice.
DELETE FROM "TakeoffCount" a
USING "TakeoffCount" b
WHERE a."takeoffId" = b."takeoffId"
  AND a."key" = b."key"
  AND (a."updatedAt", a."id") < (b."updatedAt", b."id");

DROP INDEX IF EXISTS "TakeoffCount_takeoffId_key_idx";

CREATE UNIQUE INDEX "TakeoffCount_takeoffId_key_key" ON "TakeoffCount"("takeoffId", "key");
