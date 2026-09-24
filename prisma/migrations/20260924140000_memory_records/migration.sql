-- Institutional memory, source-backed by construction: every record pins the records it came from by
-- digest, so memory whose sources have changed reads as stale rather than as knowledge.
CREATE TYPE "MemoryKind" AS ENUM ('SOURCE_FACT', 'DERIVED_METRIC', 'INTERPRETATION', 'LESSON');
CREATE TYPE "MemoryStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED');

CREATE TABLE "MemoryRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "kind" "MemoryKind" NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT,
    "subjectLabel" TEXT NOT NULL,
    "statement" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "sources" JSONB NOT NULL,
    "status" "MemoryStatus" NOT NULL DEFAULT 'PROPOSED',
    "proposedById" TEXT NOT NULL,
    "proposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    CONSTRAINT "MemoryRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MemoryRecord_organizationId_status_proposedAt_idx" ON "MemoryRecord"("organizationId", "status", "proposedAt");
CREATE INDEX "MemoryRecord_organizationId_subjectType_subjectId_idx" ON "MemoryRecord"("organizationId", "subjectType", "subjectId");

ALTER TABLE "MemoryRecord" ADD CONSTRAINT "MemoryRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
