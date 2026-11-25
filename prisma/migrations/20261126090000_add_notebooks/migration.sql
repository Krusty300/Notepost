-- CreateTable
CREATE TABLE "notebook" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notebook_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "note" ADD COLUMN "notebookId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "notebook_userId_name_key" ON "notebook"("userId", "name");

-- CreateIndex
CREATE INDEX "note_userId_notebookId_deletedAt_updatedAt_idx" ON "note"("userId", "notebookId", "deletedAt", "updatedAt");

-- AddForeignKey
ALTER TABLE "notebook" ADD CONSTRAINT "notebook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note" ADD CONSTRAINT "note_notebookId_fkey" FOREIGN KEY ("notebookId") REFERENCES "notebook"("id") ON DELETE SET NULL ON UPDATE CASCADE;
