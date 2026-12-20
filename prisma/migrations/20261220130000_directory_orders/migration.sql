-- CreateEnum
CREATE TYPE "DirectoryStage" AS ENUM ('QUEUED', 'WORKING', 'BLOCKED', 'SUBMITTED', 'LIVE', 'DECLINED');

-- CreateTable
CREATE TABLE "DirectoryOrder" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "submissionId" TEXT,
    "name" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "assetUrl" TEXT,
    "quantity" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "productId" TEXT NOT NULL,
    "sessionId" TEXT,
    "paymentId" TEXT,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DirectoryOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectoryTask" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "domain" TEXT,
    "stage" "DirectoryStage" NOT NULL DEFAULT 'QUEUED',
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DirectoryTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectoryEvent" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "stage" "DirectoryStage" NOT NULL,
    "note" TEXT NOT NULL,
    "listingUrl" TEXT,
    "hasProof" BOOLEAN NOT NULL DEFAULT false,
    "proof" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DirectoryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DirectoryOrder_sessionId_key" ON "DirectoryOrder"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "DirectoryOrder_paymentId_key" ON "DirectoryOrder"("paymentId");

-- CreateIndex
CREATE INDEX "DirectoryOrder_ownerId_createdAt_idx" ON "DirectoryOrder"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "DirectoryOrder_status_paidAt_idx" ON "DirectoryOrder"("status", "paidAt");

-- CreateIndex
CREATE UNIQUE INDEX "DirectoryTask_orderId_position_key" ON "DirectoryTask"("orderId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "DirectoryTask_orderId_domain_key" ON "DirectoryTask"("orderId", "domain");

-- CreateIndex
CREATE INDEX "DirectoryEvent_taskId_createdAt_idx" ON "DirectoryEvent"("taskId", "createdAt");

-- AddForeignKey
ALTER TABLE "DirectoryOrder" ADD CONSTRAINT "DirectoryOrder_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectoryTask" ADD CONSTRAINT "DirectoryTask_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "DirectoryOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectoryEvent" ADD CONSTRAINT "DirectoryEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "DirectoryTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the server-side database owner can access private orders and evidence.
ALTER TABLE "DirectoryOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DirectoryTask" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DirectoryEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DirectoryOrder" ADD CONSTRAINT "DirectoryOrder_package_check"
  CHECK (("quantity", "amountCents") IN ((50, 4900), (110, 9900))
    OR ("amountCents" = 0 AND "quantity" IN (50, 110) AND "status" = 'PAID'
        AND "sessionId" IS NULL AND "paymentId" IS NULL AND "productId" = 'admin'));
ALTER TABLE "DirectoryEvent" ADD CONSTRAINT "DirectoryEvent_proof_check"
  CHECK ("hasProof" = ("proof" IS NOT NULL));
