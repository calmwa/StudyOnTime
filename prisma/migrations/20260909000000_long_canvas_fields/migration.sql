-- Widen variable Canvas/user content; preserve existing values and identifiers.
ALTER TABLE `user_settings` MODIFY `encrypted_canvas_token` TEXT NULL;
ALTER TABLE `courses` MODIFY `code` TEXT NOT NULL, MODIFY `name` TEXT NOT NULL, MODIFY `grading_scale_json` TEXT NULL;
ALTER TABLE `assignment_categories` MODIFY `name` TEXT NOT NULL;
ALTER TABLE `assignments` MODIFY `name` TEXT NOT NULL;
ALTER TABLE `study_tasks` MODIFY `title` TEXT NOT NULL, MODIFY `notes` TEXT NULL;
ALTER TABLE `announcements` MODIFY `title` TEXT NOT NULL;
ALTER TABLE `documents` MODIFY `file_name` TEXT NOT NULL, MODIFY `canvas_url` TEXT NULL;
