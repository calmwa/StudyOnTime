CREATE TABLE `notification_preferences` (
  `user_id` VARCHAR(191) NOT NULL,
  `assignments_enabled` BOOLEAN NOT NULL DEFAULT false,
  `lead_minutes` INTEGER NOT NULL DEFAULT 120,
  `repeat_minutes` INTEGER NOT NULL DEFAULT 0,
  `announcements_enabled` BOOLEAN NOT NULL DEFAULT false,
  `announcements_since` DATETIME(3) NULL,
  `next_announcement_check_at` DATETIME(3) NULL,
  `next_check_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lease_token` VARCHAR(191) NULL,
  `locked_until` DATETIME(3) NULL,
  `last_checked_at` DATETIME(3) NULL,
  `processing_error` TEXT NULL,
  PRIMARY KEY (`user_id`),
  INDEX `notification_preferences_next_check_at_locked_until_idx` (`next_check_at`, `locked_until`),
  CONSTRAINT `notification_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(32) NOT NULL,
  `source_id` VARCHAR(191) NOT NULL,
  `title` TEXT NOT NULL,
  `body` TEXT NOT NULL,
  `href` VARCHAR(191) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `expires_at` DATETIME(3) NOT NULL,
  `read_at` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  INDEX `notifications_user_id_expires_at_created_at_idx` (`user_id`, `expires_at`, `created_at`),
  INDEX `notifications_user_id_kind_source_id_idx` (`user_id`, `kind`, `source_id`),
  CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
