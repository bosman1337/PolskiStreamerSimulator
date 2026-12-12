-- Version 2 of the gameplay settings: weekly living costs of 130 zł instead of 200 zł, the
-- owner's decision after the balance simulation (docs/15-balance-simulation.md). Every other
-- value stays, the score multipliers of the starting points (×2 / ×1.4 / ×1) among them.
--
-- The change is made the way the admin panel makes one: a new version, a copy of the newest
-- one with the values below merged in (`||` replaces the keys it names), written by `system`
-- now. Version 1 is not edited and a career keeps the version it started on. The living costs
-- are set to 130 zł even when the superadmin changed them before this runs; every other value
-- the superadmin changed is kept. The balance simulation reads the values between the `$json$`
-- and merges them the same way (src/simulation/settings-source.ts).
BEGIN;

INSERT INTO "settings_versions" ("settings", "created_by_login")
SELECT "settings" || $json${
  "livingCosts": 130
}$json$::jsonb, 'system'
FROM "settings_versions"
ORDER BY "id" DESC
LIMIT 1;

COMMIT;
