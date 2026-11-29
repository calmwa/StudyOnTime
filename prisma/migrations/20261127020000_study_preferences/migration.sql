ALTER TABLE `user_settings`
 ADD COLUMN `study_preferences_json` TEXT NULL,
 ADD COLUMN `study_preferences_revision` INTEGER NOT NULL DEFAULT 0;
