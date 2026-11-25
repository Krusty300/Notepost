-- Enable trigram similarity/search operators for PostgreSQL text search.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Supports the default "pinned first, recently updated" cursor pagination.
CREATE INDEX IF NOT EXISTS "note_userId_pinned_updatedAt_idx"
  ON "note"("userId", "pinned" DESC, "updatedAt" DESC);

-- Supports case-insensitive substring search on title and content.
CREATE INDEX IF NOT EXISTS "note_title_trgm_idx"
  ON "note" USING gin ("title" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "note_content_trgm_idx"
  ON "note" USING gin ("content" gin_trgm_ops);

-- Supports exact tag filtering with = ANY("tags").
CREATE INDEX IF NOT EXISTS "note_tags_gin_idx"
  ON "note" USING gin ("tags");
