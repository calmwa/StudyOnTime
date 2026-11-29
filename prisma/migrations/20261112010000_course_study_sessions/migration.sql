CREATE TABLE `course_study_sessions` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `course_id` VARCHAR(191) NOT NULL,
  `revision` INTEGER NOT NULL DEFAULT 0,
  `messages_json` LONGTEXT NOT NULL,
  `sources_json` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `course_study_sessions_user_id_course_id_key` (`user_id`,`course_id`),
  CONSTRAINT `course_study_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `course_study_sessions_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
