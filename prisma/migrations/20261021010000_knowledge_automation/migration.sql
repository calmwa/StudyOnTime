ALTER TABLE `knowledge_extraction_runs`
 ADD COLUMN `automatic_revision` INTEGER NULL,
 ADD COLUMN `automatic_domain` VARCHAR(255) NULL;
CREATE TABLE `knowledge_automation` (
 `course_id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL,
 `domain` VARCHAR(255) NOT NULL, `enabled` BOOLEAN NOT NULL DEFAULT false,
 `revision` INTEGER NOT NULL DEFAULT 1, `scan_cursor` VARCHAR(191) NOT NULL DEFAULT '',
 `scanned_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`course_id`), INDEX `knowledge_automation_enabled_scanned_at_idx` (`enabled`,`scanned_at`),
 CONSTRAINT `knowledge_automation_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_automation_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
