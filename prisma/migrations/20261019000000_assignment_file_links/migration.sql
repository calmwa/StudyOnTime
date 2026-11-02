CREATE TABLE `assignment_file_links` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `course_id` VARCHAR(191) NOT NULL,
  `assignment_id` VARCHAR(191) NOT NULL,
  `canvas_file_id` INTEGER NOT NULL,
  `domain` VARCHAR(255) NOT NULL,
  `origin` VARCHAR(32) NOT NULL DEFAULT 'assignment_link',
  `upstream_reference` VARCHAR(255) NOT NULL,
  `instructions_hash` VARCHAR(64) NOT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `assignment_file_links_assignment_id_canvas_file_id_key` (`assignment_id`, `canvas_file_id`),
  INDEX `assignment_file_links_user_id_course_id_idx` (`user_id`, `course_id`),
  CONSTRAINT `assignment_file_links_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `assignment_file_links_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `assignment_file_links_assignment_id_fkey` FOREIGN KEY (`assignment_id`) REFERENCES `assignments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
