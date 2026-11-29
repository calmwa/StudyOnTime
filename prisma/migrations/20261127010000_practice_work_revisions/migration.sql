CREATE TABLE `knowledge_practice_work_revisions` (
 `id` VARCHAR(64) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `attempt_id` VARCHAR(191) NOT NULL,
 `revision` INTEGER NOT NULL,
 `input_fingerprint` VARCHAR(64) NOT NULL,
 `payload_json` LONGTEXT NULL,
 `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`),
 UNIQUE INDEX `knowledge_practice_work_revisions_attempt_id_revision_key` (`attempt_id`,`revision`),
 INDEX `practice_work_owner_attempt_idx` (`user_id`,`attempt_id`),
 CONSTRAINT `knowledge_practice_work_revisions_attempt_id_fkey` FOREIGN KEY (`attempt_id`) REFERENCES `knowledge_practice_attempts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
