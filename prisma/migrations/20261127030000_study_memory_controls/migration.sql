ALTER TABLE `courses`
  ADD COLUMN `study_memory_json` TEXT NULL,
  ADD COLUMN `study_memory_revision` INTEGER NOT NULL DEFAULT 0;
