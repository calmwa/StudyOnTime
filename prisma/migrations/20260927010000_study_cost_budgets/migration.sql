ALTER TABLE `study_usage`
 ADD COLUMN `cost_reservation_micros` INTEGER NULL,
 ADD COLUMN `estimated_cost_micros` INTEGER NULL,
 ADD COLUMN `cost_rates_json` TEXT NULL;
CREATE TABLE `study_cost_budgets` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NULL,
 `day` DATETIME(3) NOT NULL, `reserved_micros` INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (`id`),
 CONSTRAINT `study_cost_budgets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
