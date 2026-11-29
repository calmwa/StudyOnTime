ALTER TABLE `courses`
 ADD COLUMN `canvas_snapshot_domain` VARCHAR(255) NULL,
 ADD COLUMN `canvas_snapshot_connection` VARCHAR(64) NULL,
 ADD COLUMN `canvas_snapshot_at` DATETIME(3) NULL;

CREATE TABLE `assignment_academic_evidence` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL, `course_id` VARCHAR(191) NOT NULL,
 `assignment_id` VARCHAR(191) NOT NULL, `revision` INTEGER NOT NULL DEFAULT 0,
 `status` VARCHAR(20) NOT NULL, `scope_fingerprint` VARCHAR(64) NULL, `source_hash` VARCHAR(64) NULL,
 `payload_json` LONGTEXT NULL, `request_id` VARCHAR(36) NOT NULL, `action_fingerprint` VARCHAR(64) NOT NULL,
 `observed_at` DATETIME(3) NULL,
 PRIMARY KEY (`id`), UNIQUE INDEX `assignment_academic_evidence_assignment_id_key` (`assignment_id`),
 INDEX `assignment_academic_evidence_user_id_course_id_idx` (`user_id`,`course_id`),
 CONSTRAINT `academic_evidence_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `academic_evidence_course_fk` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `academic_evidence_assignment_fk` FOREIGN KEY (`assignment_id`) REFERENCES `assignments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_practice_attempt_controls` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL, `course_id` VARCHAR(191) NOT NULL,
 `assignment_id` VARCHAR(191) NOT NULL, `revision` INTEGER NOT NULL, `state` VARCHAR(20) NOT NULL,
 `replacement_id` VARCHAR(191) NULL, `input_fingerprint` VARCHAR(64) NOT NULL,
 `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`), UNIQUE INDEX `knowledge_practice_attempt_controls_replacement_id_key` (`replacement_id`),
 INDEX `knowledge_practice_attempt_controls_user_id_course_id_idx` (`user_id`,`course_id`),
 CONSTRAINT `practice_controls_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `practice_controls_course_fk` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `practice_controls_assignment_fk` FOREIGN KEY (`assignment_id`) REFERENCES `assignments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
