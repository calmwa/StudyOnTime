CREATE TABLE `knowledge_relation_feedback` (
 `id` VARCHAR(191) NOT NULL, `user_id` VARCHAR(191) NOT NULL, `course_id` VARCHAR(191) NOT NULL,
 `relation_id` VARCHAR(191) NOT NULL, `evidence_id` VARCHAR(191) NOT NULL,
 `kind` VARCHAR(32) NOT NULL, `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY (`id`), INDEX `knowledge_relation_feedback_owner_course_idx` (`user_id`,`course_id`),
 INDEX `knowledge_relation_feedback_relation_time_idx` (`relation_id`,`occurred_at`),
 CONSTRAINT `knowledge_relation_feedback_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relation_feedback_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relation_feedback_relation_id_fkey` FOREIGN KEY (`relation_id`) REFERENCES `knowledge_relations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relation_feedback_evidence_id_fkey` FOREIGN KEY (`evidence_id`) REFERENCES `knowledge_evidence` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
