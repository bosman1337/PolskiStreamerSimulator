-- The data model of docs/08-tech.md: every table, with the rules the database itself keeps.
-- Only new tables, types and indexes: nothing that the code already deployed reads or
-- writes is changed, so the previous API version keeps working.
BEGIN;

-- CreateEnum
CREATE TYPE "admin_role" AS ENUM ('superadmin', 'admin');

-- CreateEnum
CREATE TYPE "situation_type" AS ENUM ('talking', 'appearance', 'gaming', 'chat_handling');

-- CreateEnum
CREATE TYPE "result_tier" AS ENUM ('critical_failure', 'failure', 'success', 'critical_success');

-- CreateEnum
CREATE TYPE "phrase_kind" AS ENUM ('beginning', 'ending');

-- CreateEnum
CREATE TYPE "chat_moment" AS ENUM ('any', 'success', 'failure', 'critical');

-- CreateEnum
CREATE TYPE "gender" AS ENUM ('male', 'female');

-- CreateEnum
CREATE TYPE "end_reason" AS ENUM ('completed', 'bankruptcy', 'career_ending_outcome');

-- CreateTable
CREATE TABLE "admins" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "login" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "admin_role" NOT NULL,
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "failed_logins" SMALLINT NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "admin_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings_versions" (
    "id" SERIAL NOT NULL,
    "settings" JSONB NOT NULL,
    "created_by_admin_id" UUID,
    "created_by_login" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "other_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_login" TEXT,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "other_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "statuses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "effects" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "odklejka_min" SMALLINT NOT NULL DEFAULT 0,
    "odklejka_max" SMALLINT NOT NULL DEFAULT 100,
    "effects" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "situations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "internal_title" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "odklejka_min" SMALLINT NOT NULL DEFAULT 0,
    "odklejka_max" SMALLINT NOT NULL DEFAULT 100,
    "week_min" SMALLINT,
    "week_max" SMALLINT,
    "required_status_id" UUID,
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "source_note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "situations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "choices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "situation_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "label" TEXT NOT NULL,
    "situation_type" "situation_type",
    "threshold" SMALLINT,
    "cost" INTEGER NOT NULL DEFAULT 0,
    "no_roll" BOOLEAN NOT NULL DEFAULT false,
    "odklejka_min" SMALLINT,
    "odklejka_max" SMALLINT,
    "required_status_id" UUID,

    CONSTRAINT "choices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outcomes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "choice_id" UUID NOT NULL,
    "tier" "result_tier",
    "text" TEXT NOT NULL,
    "effects" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nickname_phrases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "text" TEXT NOT NULL,
    "kind" "phrase_kind" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nickname_phrases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "text" TEXT NOT NULL,
    "odklejka_min" SMALLINT NOT NULL DEFAULT 0,
    "odklejka_max" SMALLINT NOT NULL DEFAULT 100,
    "moment" "chat_moment" NOT NULL DEFAULT 'any',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "masked_words" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "word" TEXT NOT NULL,
    "is_stem" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "masked_words_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "careers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_hash" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "gender" "gender" NOT NULL,
    "starting_point" TEXT NOT NULL,
    "settings_version_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "week" SMALLINT NOT NULL DEFAULT 1,
    "money" INTEGER NOT NULL,
    "subscriptions" INTEGER NOT NULL,
    "microphone_level" SMALLINT NOT NULL,
    "camera_level" SMALLINT NOT NULL,
    "computer_level" SMALLINT NOT NULL,
    "monitor_level" SMALLINT NOT NULL,
    "odklejka" SMALLINT NOT NULL,
    "active_effects" JSONB NOT NULL DEFAULT '[]',
    "active_sponsor" JSONB,
    "pending_step" JSONB,
    "end_reason" "end_reason",
    "ended_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "careers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_statuses" (
    "career_id" UUID NOT NULL,
    "status_id" UUID NOT NULL,
    "acquired_week" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "career_statuses_pkey" PRIMARY KEY ("career_id","status_id")
);

-- CreateTable
CREATE TABLE "career_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "career_id" UUID NOT NULL,
    "step_number" INTEGER NOT NULL,
    "week" SMALLINT NOT NULL,
    "situation_id" UUID NOT NULL,
    "choice_id" UUID,
    "roll" SMALLINT,
    "modifier" SMALLINT NOT NULL DEFAULT 0,
    "threshold" SMALLINT,
    "result_tier" "result_tier",
    "cost" INTEGER NOT NULL DEFAULT 0,
    "outcome" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "career_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "career_id" UUID NOT NULL,
    "nick" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "points_subscriptions" INTEGER NOT NULL,
    "points_money" INTEGER NOT NULL,
    "points_equipment" INTEGER NOT NULL,
    "points_weeks" INTEGER NOT NULL,
    "multiplier_percent" INTEGER NOT NULL,
    "starting_point" TEXT NOT NULL,
    "final_money" INTEGER NOT NULL,
    "final_subscriptions" INTEGER NOT NULL,
    "final_microphone" SMALLINT NOT NULL,
    "final_camera" SMALLINT NOT NULL,
    "final_computer" SMALLINT NOT NULL,
    "final_monitor" SMALLINT NOT NULL,
    "final_odklejka" SMALLINT NOT NULL,
    "end_reason" "end_reason" NOT NULL,
    "weeks_survived" SMALLINT NOT NULL,
    "settings_version_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMPTZ(3),
    "removed_by_login" TEXT,

    CONSTRAINT "ranking_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admins_login_key" ON "admins"("login");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_token_hash_key" ON "admin_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "admin_sessions_admin_id_idx" ON "admin_sessions"("admin_id");

-- CreateIndex
CREATE INDEX "admin_sessions_expires_at_idx" ON "admin_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "situations_required_status_id_idx" ON "situations"("required_status_id");

-- CreateIndex
CREATE INDEX "choices_required_status_id_idx" ON "choices"("required_status_id");

-- CreateIndex
CREATE UNIQUE INDEX "choices_situation_id_position_key" ON "choices"("situation_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "outcomes_choice_id_tier_key" ON "outcomes"("choice_id", "tier");

-- CreateIndex
CREATE UNIQUE INDEX "nickname_phrases_kind_text_key" ON "nickname_phrases"("kind", "text");

-- CreateIndex
CREATE UNIQUE INDEX "masked_words_word_key" ON "masked_words"("word");

-- CreateIndex
CREATE UNIQUE INDEX "careers_token_hash_key" ON "careers"("token_hash");

-- CreateIndex
CREATE INDEX "careers_ended_at_updated_at_idx" ON "careers"("ended_at", "updated_at");

-- CreateIndex
CREATE INDEX "careers_settings_version_id_idx" ON "careers"("settings_version_id");

-- CreateIndex
CREATE INDEX "career_statuses_status_id_idx" ON "career_statuses"("status_id");

-- CreateIndex
CREATE INDEX "career_log_career_id_situation_id_idx" ON "career_log"("career_id", "situation_id");

-- CreateIndex
CREATE INDEX "career_log_situation_id_idx" ON "career_log"("situation_id");

-- CreateIndex
CREATE INDEX "career_log_choice_id_idx" ON "career_log"("choice_id");

-- CreateIndex
CREATE UNIQUE INDEX "career_log_career_id_step_number_key" ON "career_log"("career_id", "step_number");

-- CreateIndex
CREATE UNIQUE INDEX "ranking_entries_career_id_key" ON "ranking_entries"("career_id");

-- CreateIndex
CREATE INDEX "ranking_entries_settings_version_id_score_created_at_idx" ON "ranking_entries"("settings_version_id", "score" DESC, "created_at");

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings_versions" ADD CONSTRAINT "settings_versions_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "situations" ADD CONSTRAINT "situations_required_status_id_fkey" FOREIGN KEY ("required_status_id") REFERENCES "statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "choices" ADD CONSTRAINT "choices_situation_id_fkey" FOREIGN KEY ("situation_id") REFERENCES "situations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "choices" ADD CONSTRAINT "choices_required_status_id_fkey" FOREIGN KEY ("required_status_id") REFERENCES "statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_choice_id_fkey" FOREIGN KEY ("choice_id") REFERENCES "choices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "careers" ADD CONSTRAINT "careers_settings_version_id_fkey" FOREIGN KEY ("settings_version_id") REFERENCES "settings_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_statuses" ADD CONSTRAINT "career_statuses_career_id_fkey" FOREIGN KEY ("career_id") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_statuses" ADD CONSTRAINT "career_statuses_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "statuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_log" ADD CONSTRAINT "career_log_career_id_fkey" FOREIGN KEY ("career_id") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_log" ADD CONSTRAINT "career_log_situation_id_fkey" FOREIGN KEY ("situation_id") REFERENCES "situations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "career_log" ADD CONSTRAINT "career_log_choice_id_fkey" FOREIGN KEY ("choice_id") REFERENCES "choices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ranking_entries" ADD CONSTRAINT "ranking_entries_career_id_fkey" FOREIGN KEY ("career_id") REFERENCES "careers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ranking_entries" ADD CONSTRAINT "ranking_entries_settings_version_id_fkey" FOREIGN KEY ("settings_version_id") REFERENCES "settings_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma cannot express. Prisma neither creates nor drops these, so they are not in
-- schema.prisma; the tests in src/database/data-model.db.test.ts prove each of them.

-- At most one superadmin (docs/10-admin-panel.md); ADM-1 creates that one.
CREATE UNIQUE INDEX "admins_one_superadmin" ON "admins" ("role") WHERE "role" = 'superadmin';

-- At most one outcome without a tier per choice: the unique index on (choice_id, tier)
-- does not stop two rows with an empty tier, this one does. Whether a choice has no roll (and
-- so exactly this one outcome) or a roll (and so four tiers) is checked by the editor and the
-- API (docs/10), not by the database.
CREATE UNIQUE INDEX "outcomes_one_untiered" ON "outcomes" ("choice_id") WHERE "tier" IS NULL;

ALTER TABLE "admins"
  ADD CONSTRAINT "admins_login_lowercase" CHECK (char_length("login") > 0 AND "login" = lower("login")),
  ADD CONSTRAINT "admins_failed_logins_not_negative" CHECK ("failed_logins" >= 0);

ALTER TABLE "admin_sessions"
  ADD CONSTRAINT "admin_sessions_expires_after_creation" CHECK ("expires_at" > "created_at");

ALTER TABLE "settings_versions"
  ADD CONSTRAINT "settings_versions_settings_is_object" CHECK (jsonb_typeof("settings") = 'object');

ALTER TABLE "other_settings"
  ADD CONSTRAINT "other_settings_key_not_empty" CHECK (char_length("key") > 0);

ALTER TABLE "statuses"
  ADD CONSTRAINT "statuses_name_not_empty" CHECK (char_length("name") > 0),
  ADD CONSTRAINT "statuses_effects_is_list" CHECK (jsonb_typeof("effects") = 'array');

ALTER TABLE "sponsors"
  ADD CONSTRAINT "sponsors_name_not_empty" CHECK (char_length("name") > 0),
  ADD CONSTRAINT "sponsors_effects_is_list" CHECK (jsonb_typeof("effects") = 'array'),
  ADD CONSTRAINT "sponsors_odklejka_range" CHECK ("odklejka_min" >= 0 AND "odklejka_max" <= 100 AND "odklejka_min" <= "odklejka_max");

ALTER TABLE "situations"
  ADD CONSTRAINT "situations_text_not_empty" CHECK (char_length("internal_title") > 0 AND char_length("text") > 0),
  ADD CONSTRAINT "situations_odklejka_range" CHECK ("odklejka_min" >= 0 AND "odklejka_max" <= 100 AND "odklejka_min" <= "odklejka_max"),
  ADD CONSTRAINT "situations_week_range" CHECK (
    ("week_min" IS NULL OR "week_min" >= 1)
    AND ("week_max" IS NULL OR "week_max" >= 1)
    AND ("week_min" IS NULL OR "week_max" IS NULL OR "week_min" <= "week_max")
  );

ALTER TABLE "choices"
  ADD CONSTRAINT "choices_label_not_empty" CHECK (char_length("label") > 0),
  ADD CONSTRAINT "choices_position_positive" CHECK ("position" >= 1),
  ADD CONSTRAINT "choices_cost_not_negative" CHECK ("cost" >= 0),
  -- A rolled choice has a threshold and the type of the equipment that modifies the roll;
  -- a choice without a roll has neither.
  ADD CONSTRAINT "choices_roll_fields" CHECK (
    CASE WHEN "no_roll"
      THEN "threshold" IS NULL AND "situation_type" IS NULL
      ELSE "threshold" IS NOT NULL AND "threshold" >= 1 AND "situation_type" IS NOT NULL
    END
  ),
  ADD CONSTRAINT "choices_odklejka_range" CHECK (
    ("odklejka_min" IS NULL) = ("odklejka_max" IS NULL)
    AND ("odklejka_min" IS NULL OR ("odklejka_min" >= 0 AND "odklejka_max" <= 100 AND "odklejka_min" <= "odklejka_max"))
  );

ALTER TABLE "outcomes"
  ADD CONSTRAINT "outcomes_text_not_empty" CHECK (char_length("text") > 0),
  ADD CONSTRAINT "outcomes_effects_is_list" CHECK (jsonb_typeof("effects") = 'array');

ALTER TABLE "nickname_phrases"
  ADD CONSTRAINT "nickname_phrases_text_not_empty" CHECK (char_length("text") > 0);

ALTER TABLE "chat_messages"
  ADD CONSTRAINT "chat_messages_text_not_empty" CHECK (char_length("text") > 0),
  ADD CONSTRAINT "chat_messages_odklejka_range" CHECK ("odklejka_min" >= 0 AND "odklejka_max" <= 100 AND "odklejka_min" <= "odklejka_max");

ALTER TABLE "masked_words"
  ADD CONSTRAINT "masked_words_word_lowercase" CHECK (char_length("word") > 0 AND "word" = lower("word"));

ALTER TABLE "careers"
  ADD CONSTRAINT "careers_nickname_not_empty" CHECK (char_length("nickname") > 0),
  ADD CONSTRAINT "careers_version_not_negative" CHECK ("version" >= 0),
  ADD CONSTRAINT "careers_week_positive" CHECK ("week" >= 1),
  ADD CONSTRAINT "careers_subscriptions_not_negative" CHECK ("subscriptions" >= 0),
  ADD CONSTRAINT "careers_equipment_levels" CHECK (
    "microphone_level" BETWEEN 1 AND 5 AND "camera_level" BETWEEN 1 AND 5
    AND "computer_level" BETWEEN 1 AND 5 AND "monitor_level" BETWEEN 1 AND 5
  ),
  ADD CONSTRAINT "careers_odklejka_range" CHECK ("odklejka" BETWEEN 0 AND 100),
  ADD CONSTRAINT "careers_active_effects_is_list" CHECK (jsonb_typeof("active_effects") = 'array'),
  ADD CONSTRAINT "careers_active_sponsor_is_object" CHECK ("active_sponsor" IS NULL OR jsonb_typeof("active_sponsor") = 'object'),
  ADD CONSTRAINT "careers_pending_step_is_object" CHECK ("pending_step" IS NULL OR jsonb_typeof("pending_step") = 'object'),
  -- An ended career has both the reason and the time; a running one has neither.
  ADD CONSTRAINT "careers_end_fields_together" CHECK (("end_reason" IS NULL) = ("ended_at" IS NULL));

ALTER TABLE "career_statuses"
  ADD CONSTRAINT "career_statuses_week_positive" CHECK ("acquired_week" >= 1);

ALTER TABLE "career_log"
  ADD CONSTRAINT "career_log_step_positive" CHECK ("step_number" >= 1 AND "week" >= 1),
  ADD CONSTRAINT "career_log_cost_not_negative" CHECK ("cost" >= 0),
  -- A roll, its threshold and its result tier exist together (a choice without a roll has none).
  ADD CONSTRAINT "career_log_roll_fields" CHECK (
    ("roll" IS NULL AND "threshold" IS NULL AND "result_tier" IS NULL)
    OR ("roll" IS NOT NULL AND "roll" BETWEEN 1 AND 20 AND "threshold" IS NOT NULL AND "threshold" >= 1 AND "result_tier" IS NOT NULL)
  ),
  ADD CONSTRAINT "career_log_outcome_is_object" CHECK (jsonb_typeof("outcome") = 'object');

ALTER TABLE "ranking_entries"
  ADD CONSTRAINT "ranking_entries_nick_not_empty" CHECK (char_length("nick") > 0),
  ADD CONSTRAINT "ranking_entries_points_not_negative" CHECK (
    "score" >= 0 AND "points_subscriptions" >= 0 AND "points_money" >= 0
    AND "points_equipment" >= 0 AND "points_weeks" >= 0
  ),
  ADD CONSTRAINT "ranking_entries_multiplier_positive" CHECK ("multiplier_percent" > 0),
  ADD CONSTRAINT "ranking_entries_final_state" CHECK (
    "final_subscriptions" >= 0 AND "weeks_survived" >= 0
    AND "final_microphone" BETWEEN 1 AND 5 AND "final_camera" BETWEEN 1 AND 5
    AND "final_computer" BETWEEN 1 AND 5 AND "final_monitor" BETWEEN 1 AND 5
    AND "final_odklejka" BETWEEN 0 AND 100
  ),
  -- A removed entry names who removed it.
  ADD CONSTRAINT "ranking_entries_removal_together" CHECK (("removed_at" IS NULL) = ("removed_by_login" IS NULL));

COMMIT;
