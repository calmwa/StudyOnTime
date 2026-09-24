CREATE TABLE `study_imports` (
 `course_id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL,
 `domain` VARCHAR(191) NOT NULL, `enabled` BOOLEAN NOT NULL DEFAULT false,
 `run_id` VARCHAR(191) NOT NULL, `status` VARCHAR(191) NOT NULL DEFAULT 'queued',
 `requested_at` DOUBLE NOT NULL, `synced_at` DOUBLE NULL, `last_error` TEXT NULL, `revision` INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (`course_id`), INDEX `study_imports_enabled_status_requested_at_idx` (`enabled`,`status`,`requested_at`),
 FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `study_materials` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL, `course_id` VARCHAR(191) NOT NULL,
 `canvas_file_id` INTEGER NOT NULL, `fingerprint` VARCHAR(191) NOT NULL, `name` TEXT NOT NULL,
 `status` VARCHAR(191) NOT NULL, `message` TEXT NULL, `document_id` VARCHAR(191) NULL,
 `page_count` INTEGER NOT NULL DEFAULT 0, `text_pages` INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY (`id`), UNIQUE INDEX `study_materials_course_id_canvas_file_id_key` (`course_id`,`canvas_file_id`),
 INDEX `study_materials_user_id_course_id_idx` (`user_id`,`course_id`),
 FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `documents` ADD COLUMN `study_available` BOOLEAN NOT NULL DEFAULT true,
 ADD COLUMN `material_id` VARCHAR(191) NULL,
 ADD CONSTRAINT `documents_material_id_fkey` FOREIGN KEY (`material_id`) REFERENCES `study_materials` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
