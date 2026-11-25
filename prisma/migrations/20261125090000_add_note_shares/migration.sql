-- CreateTable
CREATE TABLE "note_share" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "note_share_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "note_share_noteId_key" ON "note_share"("noteId");

-- CreateIndex
CREATE UNIQUE INDEX "note_share_tokenHash_key" ON "note_share"("tokenHash");

-- CreateIndex
CREATE INDEX "note_share_userId_createdAt_idx" ON "note_share"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "note_share" ADD CONSTRAINT "note_share_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "note"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_share" ADD CONSTRAINT "note_share_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
