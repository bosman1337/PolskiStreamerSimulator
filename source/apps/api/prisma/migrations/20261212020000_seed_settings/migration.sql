-- The settings every environment starts with: version 1 of the gameplay settings and the
-- settings that are not versioned. The values are the defaults of docs/03-stats-and-dice.md
-- and docs/05-career.md; the superadmin changes them in the admin panel (a change adds a
-- new version, this one is never edited).
--
-- Safe to run on a database that already has settings: it adds nothing then. It lives in a
-- migration, not in an application start-up step, so the settings exist as soon as the schema
-- does, in every environment and in the tests, with nothing else to run.
BEGIN;

INSERT INTO "settings_versions" ("settings", "created_by_login")
SELECT $json${
  "careerLengthWeeks": 52,
  "bankruptcyLimit": -1000,
  "extraSituationChancePercent": 25,
  "incomePerSubscription": 2,
  "livingCosts": 200,
  "baseGrowthPercent": 2,
  "baseGrowthMinimum": 2,
  "startingOdklejka": 50,
  "sponsorChancePercent": 75,
  "sponsorIntervalWeeks": 4,
  "sponsorDurationWeeks": 4,
  "statusOfferRetryWeeks": 8,
  "equipment": {
    "maxLevel": 5,
    "upgradePrices": [500, 1500, 4000, 10000],
    "rollModifiers": [0, 1, 2, 3, 4]
  },
  "startingPoints": [
    {
      "id": "hard",
      "name": "Laptop w pokoju u rodziców",
      "money": 0,
      "equipment": { "microphone": 1, "camera": 1, "computer": 1, "monitor": 1 },
      "subscriptions": 10,
      "scoreMultiplierPercent": 200
    },
    {
      "id": "normal",
      "name": "Odłożone z magazynu",
      "money": 1500,
      "equipment": { "microphone": 1, "camera": 1, "computer": 1, "monitor": 1 },
      "subscriptions": 25,
      "scoreMultiplierPercent": 140
    },
    {
      "id": "easy",
      "name": "Bogaci starzy",
      "money": 6000,
      "equipment": { "microphone": 2, "camera": 2, "computer": 2, "monitor": 2 },
      "subscriptions": 50,
      "scoreMultiplierPercent": 100
    }
  ],
  "scoreWeights": {
    "subscription": 10,
    "money": 1,
    "equipmentLevel": 500,
    "week": 100
  }
}$json$::jsonb, 'system'
WHERE NOT EXISTS (SELECT 1 FROM "settings_versions");

INSERT INTO "other_settings" ("key", "value", "updated_by_login") VALUES
  ('supportLink', 'null'::jsonb, 'system'),
  ('thresholdPresets', $json$[
    { "id": "easy", "name": "Łatwy", "threshold": 8 },
    { "id": "medium", "name": "Średni", "threshold": 12 },
    { "id": "hard", "name": "Trudny", "threshold": 16 },
    { "id": "very_hard", "name": "Bardzo trudny", "threshold": 19 }
  ]$json$::jsonb, 'system'),
  ('rankingSize', '100'::jsonb, 'system'),
  ('nicknameMinLength', '3'::jsonb, 'system'),
  ('nicknameMaxLength', '20'::jsonb, 'system'),
  ('abandonedCareerDays', '30'::jsonb, 'system')
ON CONFLICT ("key") DO NOTHING;

COMMIT;
