-- CreateTable
CREATE TABLE "PlanningPass" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires" TIMESTAMP(3) NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "slots" TEXT[],
    "booked" TIMESTAMP(3),
    "fee" INTEGER NOT NULL DEFAULT 0,
    "checkout" TEXT,
    "paid" TIMESTAMP(3),
    "creditedTo" TEXT,

    CONSTRAINT "PlanningPass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanningEntry" (
    "id" TEXT NOT NULL,
    "passId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "fileKey" TEXT,
    "mime" TEXT,

    CONSTRAINT "PlanningEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlanningPass_booked_key" ON "PlanningPass"("booked");

-- CreateIndex
CREATE UNIQUE INDEX "PlanningPass_checkout_key" ON "PlanningPass"("checkout");

-- CreateIndex
CREATE UNIQUE INDEX "PlanningPass_creditedTo_key" ON "PlanningPass"("creditedTo");

-- CreateIndex
CREATE INDEX "PlanningPass_leadId_idx" ON "PlanningPass"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanningEntry_fileKey_key" ON "PlanningEntry"("fileKey");

-- AddForeignKey
ALTER TABLE "PlanningPass" ADD CONSTRAINT "PlanningPass_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanningEntry" ADD CONSTRAINT "PlanningEntry_passId_fkey" FOREIGN KEY ("passId") REFERENCES "PlanningPass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
