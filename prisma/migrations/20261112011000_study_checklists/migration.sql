CREATE TABLE `study_checklists` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `course_id` VARCHAR(191) NOT NULL,
  `assignment_id` VARCHAR(191) NOT NULL,
  `revision` INTEGER NOT NULL DEFAULT 0,
  `state_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `study_checklists_user_id_assignment_id_key` (`user_id`,`assignment_id`),
  CONSTRAINT `study_checklists_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `study_checklists_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `study_checklists_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `assignments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
