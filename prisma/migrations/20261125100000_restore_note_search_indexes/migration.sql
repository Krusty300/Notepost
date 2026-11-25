-- The add_note_images migration dropped these indexes. Restore them so
-- case-insensitive title/content search and tag filtering stay indexed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "note_userId_pinned_updatedAt_idx"
  ON "note"("userId", "pinned" DESC, "updatedAt" DESC);

CREATE INDEX IF NOT EXISTS "note_title_trgm_idx"
  ON "note" USING gin ("title" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "note_content_trgm_idx"
  ON "note" USING gin ("content" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "note_tags_gin_idx"
  ON "note" USING gin ("tags");
