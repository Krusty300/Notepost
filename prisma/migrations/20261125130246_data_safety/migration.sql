-- Preserve the manually managed pg_trgm/GIN indexes from
-- 20261125100000_restore_note_search_indexes. Prisma does not model those
-- operator classes in schema.prisma, so do not drop them here.

-- AlterTable
ALTER TABLE "note" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "note_revision" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "note_revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "backup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "label" TEXT,
    "data" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "notes" INTEGER NOT NULL,
    "images" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "note_revision_noteId_createdAt_idx" ON "note_revision"("noteId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "note_revision_userId_createdAt_idx" ON "note_revision"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "backup_userId_createdAt_idx" ON "backup"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "note_userId_deletedAt_updatedAt_idx" ON "note"("userId", "deletedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "note_userId_deletedAt_pinned_updatedAt_idx" ON "note"("userId", "deletedAt", "pinned" DESC, "updatedAt" DESC);

-- AddForeignKey
ALTER TABLE "note_revision" ADD CONSTRAINT "note_revision_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "note"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_revision" ADD CONSTRAINT "note_revision_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "backup" ADD CONSTRAINT "backup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
