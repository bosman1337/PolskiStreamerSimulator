-- The change approved by the owner on 2026-12-13 (docs/21-admin-situations.md): who changed a
-- situation. `updated_by_login` on `situations`, as on statuses, sponsors, nickname phrases, chat
-- messages and masked words (docs/20-career-journal.md); NULL for the rows that exist now.
--
-- Backward compatible (docs/08-tech.md, "Database migrations"): one nullable column, no default,
-- so the table is not rewritten and the previous API version, which neither reads nor writes it,
-- keeps working while this runs. Nothing is changed or deleted.
--
-- Rolling back means deploying the previous image tag again: the schema is not rolled back. To
-- undo this migration by hand (nothing in the old version needs it undone):
--   ALTER TABLE "situations" DROP COLUMN "updated_by_login";
-- and then `DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213140000_situations_updated_by_login'`.
BEGIN;

ALTER TABLE "situations" ADD COLUMN "updated_by_login" TEXT;

COMMIT;
