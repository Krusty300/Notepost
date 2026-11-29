-- Foreign-key lookups and verification-token lookups are hot paths.
CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session"("userId");
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account"("userId");
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification"("identifier");

-- Note tags are queried with unnest(tags) and array overlap operators. Older
-- databases already restored this index; keep the migration idempotent.
CREATE INDEX IF NOT EXISTS "note_tags_gin_idx" ON "note" USING GIN ("tags");

-- The app rejects duplicate notebook names case-insensitively, so the database
-- must enforce the same rule. Rename any rows that predate this constraint.
WITH ranked AS (
    SELECT
        "id",
        row_number() OVER (
            PARTITION BY "userId", lower("name")
            ORDER BY "createdAt" ASC, "id" ASC
        ) AS "rank"
    FROM "notebook"
)
UPDATE "notebook" AS "notebook"
SET "name" = "notebook"."name" || ' (' || substring("ranked"."id" from 1 for 8) || ')'
FROM "ranked"
WHERE "notebook"."id" = "ranked"."id"
  AND "ranked"."rank" > 1;

CREATE UNIQUE INDEX "notebook_userId_lower_name_key" ON "notebook"("userId", lower("name"));
