-- CreateTable
CREATE TABLE "tag" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "color" TEXT,
    "description" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tag_userId_nameKey_key" ON "tag"("userId", "nameKey");

-- CreateIndex
CREATE INDEX "tag_userId_name_idx" ON "tag"("userId", "name");

-- AddForeignKey
ALTER TABLE "tag" ADD CONSTRAINT "tag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill one directory row per ordinary tag already used by notes. Reserved
-- property tags (type/, status/, due/, etc.) are internal metadata, not tags
-- users manage, so they are deliberately excluded.
INSERT INTO "tag" ("id", "name", "nameKey", "userId", "createdAt", "updatedAt")
SELECT
    'tag_' || md5("userId" || ':' || "nameKey") AS "id",
    "name",
    "nameKey",
    "userId",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    SELECT
        "n"."userId" AS "userId",
        min(btrim("t"."tag")) AS "name",
        lower(btrim("t"."tag")) AS "nameKey"
    FROM "note" "n"
    CROSS JOIN LATERAL unnest("n"."tags") AS "t"("tag")
    WHERE btrim("t"."tag") <> ''
      AND length(btrim("t"."tag")) <= 30
      AND lower(btrim("t"."tag")) !~ '^(type|status|priority|due|remind|recur|completed|snooze)/'
    GROUP BY "n"."userId", lower(btrim("t"."tag"))
) AS "ordinary"
ON CONFLICT ("userId", "nameKey") DO NOTHING;
