ALTER TABLE "DirectoryOrder" ADD COLUMN "listing" JSONB;

CREATE TABLE "DirectoryAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL REFERENCES "DirectoryOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "position" INTEGER NOT NULL CHECK ("position" BETWEEN 0 AND 5),
    "image" BYTEA NOT NULL
);
CREATE UNIQUE INDEX "DirectoryAsset_orderId_position_key" ON "DirectoryAsset"("orderId", "position");
ALTER TABLE "DirectoryAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DirectoryOrder" ADD COLUMN "completionLogId" TEXT;
