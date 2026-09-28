-- CreateEnum
CREATE TYPE "TakeoffStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'READY_FOR_ESTIMATE', 'APPLIED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TakeoffAreaMode" AS ENUM ('AREA', 'LINEAR', 'UNMEASURED');

-- CreateEnum
CREATE TYPE "TakeoffSource" AS ENUM ('ENGINE', 'MANUAL', 'AI');

-- CreateEnum
CREATE TYPE "TakeoffResolution" AS ENUM ('RESOLVED', 'UNRESOLVED', 'MANUAL');

-- CreateEnum
CREATE TYPE "TakeoffProposalStatus" AS ENUM ('DRAFT', 'ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED');

-- CreateTable
CREATE TABLE "Takeoff" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "TakeoffStatus" NOT NULL DEFAULT 'DRAFT',
    "quoteId" TEXT,
    "propertyId" TEXT,
    "leadId" TEXT,
    "jobId" TEXT,
    "walkthroughNotes" TEXT,
    "sourceNotes" TEXT,
    "defaultWallHeightIn" INTEGER NOT NULL DEFAULT 96,
    "preparedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Takeoff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TakeoffArea" (
    "id" TEXT NOT NULL,
    "takeoffId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "roomType" TEXT NOT NULL DEFAULT 'OTHER',
    "mode" "TakeoffAreaMode" NOT NULL DEFAULT 'UNMEASURED',
    "lengthIn" INTEGER NOT NULL DEFAULT 0,
    "widthIn" INTEGER NOT NULL DEFAULT 0,
    "heightIn" INTEGER NOT NULL DEFAULT 96,
    "openings" JSONB NOT NULL DEFAULT '[]',
    "included" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TakeoffArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TakeoffCount" (
    "id" TEXT NOT NULL,
    "takeoffId" TEXT NOT NULL,
    "areaId" TEXT,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "source" "TakeoffSource" NOT NULL DEFAULT 'MANUAL',
    "basis" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TakeoffCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TakeoffScopeItem" (
    "id" TEXT NOT NULL,
    "takeoffId" TEXT NOT NULL,
    "areaId" TEXT,
    "itemKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(14,3),
    "quantityBasis" TEXT,
    "resolution" "TakeoffResolution" NOT NULL DEFAULT 'UNRESOLVED',
    "source" "TakeoffSource" NOT NULL DEFAULT 'MANUAL',
    "selected" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TakeoffScopeItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TakeoffProposal" (
    "id" TEXT NOT NULL,
    "takeoffId" TEXT NOT NULL,
    "status" "TakeoffProposalStatus" NOT NULL DEFAULT 'DRAFT',
    "provider" TEXT,
    "model" TEXT,
    "workflowKey" TEXT NOT NULL DEFAULT 'takeoff-proposal',
    "promptDigest" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "summary" TEXT,
    "missingInformation" JSONB NOT NULL DEFAULT '[]',
    "areaCount" INTEGER NOT NULL DEFAULT 0,
    "scopeCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TakeoffProposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Takeoff_organizationId_createdAt_idx" ON "Takeoff"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "Takeoff_quoteId_idx" ON "Takeoff"("quoteId");

-- CreateIndex
CREATE INDEX "Takeoff_propertyId_idx" ON "Takeoff"("propertyId");

-- CreateIndex
CREATE INDEX "TakeoffArea_takeoffId_sortOrder_idx" ON "TakeoffArea"("takeoffId", "sortOrder");

-- CreateIndex
CREATE INDEX "TakeoffCount_takeoffId_areaId_idx" ON "TakeoffCount"("takeoffId", "areaId");

-- CreateIndex
CREATE INDEX "TakeoffCount_takeoffId_key_idx" ON "TakeoffCount"("takeoffId", "key");

-- CreateIndex
CREATE INDEX "TakeoffScopeItem_takeoffId_areaId_idx" ON "TakeoffScopeItem"("takeoffId", "areaId");

-- CreateIndex
CREATE UNIQUE INDEX "TakeoffScopeItem_takeoffId_areaId_itemKey_key" ON "TakeoffScopeItem"("takeoffId", "areaId", "itemKey");

-- CreateIndex
CREATE INDEX "TakeoffProposal_takeoffId_createdAt_idx" ON "TakeoffProposal"("takeoffId", "createdAt");

-- CreateIndex
CREATE INDEX "TakeoffProposal_takeoffId_promptDigest_idx" ON "TakeoffProposal"("takeoffId", "promptDigest");

-- AddForeignKey
ALTER TABLE "Takeoff" ADD CONSTRAINT "Takeoff_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Takeoff" ADD CONSTRAINT "Takeoff_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Takeoff" ADD CONSTRAINT "Takeoff_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Takeoff" ADD CONSTRAINT "Takeoff_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Takeoff" ADD CONSTRAINT "Takeoff_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffArea" ADD CONSTRAINT "TakeoffArea_takeoffId_fkey" FOREIGN KEY ("takeoffId") REFERENCES "Takeoff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffCount" ADD CONSTRAINT "TakeoffCount_takeoffId_fkey" FOREIGN KEY ("takeoffId") REFERENCES "Takeoff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffCount" ADD CONSTRAINT "TakeoffCount_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "TakeoffArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffScopeItem" ADD CONSTRAINT "TakeoffScopeItem_takeoffId_fkey" FOREIGN KEY ("takeoffId") REFERENCES "Takeoff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffScopeItem" ADD CONSTRAINT "TakeoffScopeItem_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "TakeoffArea"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TakeoffProposal" ADD CONSTRAINT "TakeoffProposal_takeoffId_fkey" FOREIGN KEY ("takeoffId") REFERENCES "Takeoff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A drafted AI proposal is retained evidence. Its source payload, model and parent takeoff may
-- never be rewritten, and it may never be deleted: an accepted proposal must still be able to
-- show what was originally proposed. Only the review fields (status, reviewer, reviewedAt) move.
CREATE FUNCTION flipside_reject_takeoff_proposal_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Takeoff proposals are retained evidence and cannot be deleted';
  END IF;
  IF NEW."payload" IS DISTINCT FROM OLD."payload"
     OR NEW."promptDigest" IS DISTINCT FROM OLD."promptDigest"
     OR NEW."workflowKey" IS DISTINCT FROM OLD."workflowKey"
     OR NEW."takeoffId" IS DISTINCT FROM OLD."takeoffId"
     OR NEW."provider" IS DISTINCT FROM OLD."provider"
     OR NEW."model" IS DISTINCT FROM OLD."model"
     OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
    RAISE EXCEPTION 'A drafted takeoff proposal cannot be rewritten';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER takeoff_proposal_no_rewrite BEFORE UPDATE OR DELETE ON "TakeoffProposal" FOR EACH ROW EXECUTE FUNCTION flipside_reject_takeoff_proposal_rewrite();
CREATE TRIGGER takeoff_proposal_no_truncate BEFORE TRUNCATE ON "TakeoffProposal" FOR EACH STATEMENT EXECUTE FUNCTION flipside_reject_takeoff_proposal_rewrite();
