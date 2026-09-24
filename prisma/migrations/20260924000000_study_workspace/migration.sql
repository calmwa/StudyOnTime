ALTER TABLE `document_chunks` ADD COLUMN `page_number` INTEGER NULL;
CREATE TABLE `study_conversations` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL, `assignment_id` VARCHAR(191) NOT NULL,
 `messages_json` LONGTEXT NOT NULL, `sources_json` TEXT NOT NULL,
 `revision` INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (`id`), UNIQUE INDEX `study_conversations_user_id_assignment_id_key` (`user_id`, `assignment_id`),
 CONSTRAINT `study_conversations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `study_conversations_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `study_conversations_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `assignments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
