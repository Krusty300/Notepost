-- DropIndex
DROP INDEX "note_content_trgm_idx";

-- DropIndex
DROP INDEX "note_tags_gin_idx";

-- DropIndex
DROP INDEX "note_title_trgm_idx";

-- CreateTable
CREATE TABLE "note_image" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "note_image_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "note_image_userId_createdAt_idx" ON "note_image"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "note_image" ADD CONSTRAINT "note_image_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
