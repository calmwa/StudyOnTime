CREATE TABLE `study_usage` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL,
 `feature` VARCHAR(32) NOT NULL, `provider` VARCHAR(32) NOT NULL,
 `model` VARCHAR(191) NULL, `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
 `input_tokens` INTEGER NULL, `output_tokens` INTEGER NULL,
 `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `finished_at` DATETIME(3) NULL,
 PRIMARY KEY (`id`), INDEX `study_usage_user_id_started_at_idx` (`user_id`,`started_at`),
 CONSTRAINT `study_usage_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
