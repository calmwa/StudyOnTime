CREATE TABLE `ai_summaries` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `course_id` VARCHAR(191) NOT NULL,
  `payload` TEXT NULL,
  `lease_until` DATETIME(3) NOT NULL,
  `lease_token` VARCHAR(191) NOT NULL,
  `provider` VARCHAR(191) NULL,
  `model` VARCHAR(191) NULL,
  `input_tokens` INTEGER NULL,
  `output_tokens` INTEGER NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `ai_summaries_user_id_created_at_idx` (`user_id`, `created_at`),
  CONSTRAINT `ai_summaries_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `ai_summaries_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
