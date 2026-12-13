-- The change approved by the owner on 2026-12-13 (ticket #31), docs/20-career-journal.md:
--
--   1. who changed a piece of content: `updated_by_login` on statuses, sponsors, nickname
--      phrases, chat messages and masked words (NULL for the rows that exist now);
--   2. the journal of a career (`career_events`): the answers to sponsor offers and the equipment
--      bought between streams, for the moderator of the ranking (ADM-9);
--   3. one phrase per kind and text, whatever the case;
--   4. one shown status and one shown sponsor per name, whatever the case.
--
-- Backward compatible (docs/08-tech.md, "Database migrations"): the columns are nullable, the
-- table is new, and the previous API version neither reads nor writes any of them. The unique
-- indexes only refuse what the previous version already refused in its own checks (a name or a
-- phrase that differs in case only), so it keeps working. Nothing is changed or deleted. The
-- tables are small (content written by hand), so the indexes are built in this transaction.
--
-- The indexes cannot be built over duplicates, and the owner wants to know about them before the
-- deploy: the first statements below stop the migration with the names that clash, and change
-- nothing. A duplicate is fixed in the panel (rename or hide one of them); then Prisma has to be
-- told the failed attempt is rolled back (it refuses every later deploy with P3009 until then,
-- docker/README.md, "Migration failed (exit code 3)", step 3), and the deploy is run again.
--
-- Rolling back means deploying the previous image tag again: the schema is not rolled back. To
-- undo this migration by hand (nothing in the old version needs it undone):
--   DROP INDEX "statuses_shown_name_key", "sponsors_shown_name_key", "nickname_phrases_kind_lower_text_key";
--   DROP TABLE "career_events"; DROP TYPE "career_event_kind", "equipment_item";
--   ALTER TABLE "statuses" DROP COLUMN "updated_by_login"; (and the same for "sponsors",
--   "nickname_phrases", "chat_messages", "masked_words")
-- and then `DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213120000_content_author_career_events_names'`.
BEGIN;

-- The duplicates that would stop the indexes (3, 4), all of them in one message.
DO $$
DECLARE
  found TEXT;
  problems TEXT := '';
BEGIN
  SELECT string_agg(quote_literal("name"), ', ' ORDER BY "name") INTO found FROM (
    SELECT lower("name") AS "name" FROM "statuses" WHERE "deleted_at" IS NULL
    GROUP BY lower("name") HAVING count(*) > 1
  ) AS duplicates;
  IF found IS NOT NULL THEN
    problems := problems || E'\nstatuses that are shown share a name (compared in lower case): ' || found;
  END IF;

  SELECT string_agg(quote_literal("name"), ', ' ORDER BY "name") INTO found FROM (
    SELECT lower("name") AS "name" FROM "sponsors" WHERE "deleted_at" IS NULL
    GROUP BY lower("name") HAVING count(*) > 1
  ) AS duplicates;
  IF found IS NOT NULL THEN
    problems := problems || E'\nsponsors that are shown share a name (compared in lower case): ' || found;
  END IF;

  SELECT string_agg("kind" || ' ' || quote_literal("text"), ', ' ORDER BY "kind", "text") INTO found FROM (
    SELECT "kind", lower("text") AS "text" FROM "nickname_phrases"
    GROUP BY "kind", lower("text") HAVING count(*) > 1
  ) AS duplicates;
  IF found IS NOT NULL THEN
    problems := problems || E'\nnickname phrases share a kind and a text (compared in lower case): ' || found;
  END IF;

  IF problems <> '' THEN
    RAISE EXCEPTION 'the unique names and phrases cannot be created, fix these first:%', problems;
  END IF;
END
$$;

-- 1. The author of the last change: the login of the admin, copied (as in settings_versions), so
-- it stays readable after an admin is removed. The API writes it; it is never taken from a request.
ALTER TABLE "statuses" ADD COLUMN "updated_by_login" TEXT;
ALTER TABLE "sponsors" ADD COLUMN "updated_by_login" TEXT;
ALTER TABLE "nickname_phrases" ADD COLUMN "updated_by_login" TEXT;
ALTER TABLE "chat_messages" ADD COLUMN "updated_by_login" TEXT;
ALTER TABLE "masked_words" ADD COLUMN "updated_by_login" TEXT;

-- 2. The journal of a career.
-- CreateEnum
CREATE TYPE "career_event_kind" AS ENUM ('sponsor_accepted', 'sponsor_declined', 'purchase');

-- CreateEnum
CREATE TYPE "equipment_item" AS ENUM ('microphone', 'camera', 'computer', 'monitor');

-- CreateTable
CREATE TABLE "career_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "career_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "kind" "career_event_kind" NOT NULL,
    "week" SMALLINT NOT NULL,
    "sponsor_id" UUID,
    "sponsor_name" TEXT,
    "item" "equipment_item",
    "level" SMALLINT,
    "cost" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "career_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "career_events_career_id_revision_key" ON "career_events"("career_id", "revision");

-- CreateIndex
CREATE INDEX "career_events_sponsor_id_idx" ON "career_events"("sponsor_id");

-- AddForeignKey
ALTER TABLE "career_events" ADD CONSTRAINT "career_events_career_id_fkey" FOREIGN KEY ("career_id") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_events" ADD CONSTRAINT "career_events_sponsor_id_fkey" FOREIGN KEY ("sponsor_id") REFERENCES "sponsors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma cannot express. The tests in src/database/data-model.db.test.ts prove each of them.
-- A row is a sponsor answer (the sponsor and the name the offer showed) or a purchase (the item,
-- the level it reached and the money paid), never both.
ALTER TABLE "career_events"
  ADD CONSTRAINT "career_events_positions" CHECK ("revision" >= 1 AND "week" >= 1),
  ADD CONSTRAINT "career_events_fields" CHECK (
    CASE "kind"
      WHEN 'purchase' THEN
        "item" IS NOT NULL AND "level" IS NOT NULL AND "level" >= 2
        AND "cost" IS NOT NULL AND "cost" >= 0
        AND "sponsor_id" IS NULL AND "sponsor_name" IS NULL
      ELSE
        "sponsor_id" IS NOT NULL AND "sponsor_name" IS NOT NULL AND char_length("sponsor_name") > 0
        AND "item" IS NULL AND "level" IS NULL AND "cost" IS NULL
    END
  );

-- 3. A phrase is unique per kind and text whatever the case. The index on the exact text
-- ("nickname_phrases_kind_text_key") stays: it is what Prisma knows, and it is implied by this one.
CREATE UNIQUE INDEX "nickname_phrases_kind_lower_text_key" ON "nickname_phrases" ("kind", lower("text"));

-- 4. A status and a sponsor is unique by name among those that are shown (a hidden one keeps its
-- name and may repeat it; restoring it is refused while the name is taken, as the API does).
CREATE UNIQUE INDEX "statuses_shown_name_key" ON "statuses" (lower("name")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "sponsors_shown_name_key" ON "sponsors" (lower("name")) WHERE "deleted_at" IS NULL;

COMMIT;
