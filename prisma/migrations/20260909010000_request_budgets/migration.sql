CREATE TABLE `request_budgets` (
    `user_id` VARCHAR(191) NOT NULL,
    `scope` VARCHAR(191) NOT NULL,
    `window_start` BIGINT NOT NULL,
    `request_count` INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (`user_id`, `scope`),
    CONSTRAINT `request_budgets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
