-- The names of the side characters of a status a career holds (docs/rules/rul-7-texts.md): a
-- status text may use {{nazwa}}, {{nazwa2}}, ..., and the names are drawn once, when the status
-- is granted, and then stay the same every time the status is shown. The column holds them as
-- an object (`{ "nazwa": "Wąsaty_Dzik" }`); a status whose texts name nobody has `{}`.
--
-- Safe to run on a database that already has careers: the column is added with its default, so
-- every status they hold gets `{}` and nothing else changes. The previous API version does not
-- read or write the column.
BEGIN;

ALTER TABLE "career_statuses"
  ADD COLUMN "cast_names" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "career_statuses"
  ADD CONSTRAINT "career_statuses_cast_names_is_object" CHECK (jsonb_typeof("cast_names") = 'object');

COMMIT;
