CREATE TABLE `knowledge_concepts` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `normalized_key` VARCHAR(64) NOT NULL,
 `name` VARCHAR(160) NOT NULL,
 CONSTRAINT `knowledge_concepts_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_concepts_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 UNIQUE INDEX `knowledge_concepts_identity_key` (`user_id`, `course_id`, `normalized_key`),
 PRIMARY KEY (`id`),
 INDEX `knowledge_concepts_owner_course_idx` (`user_id`,`course_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_aliases` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `alias_key` VARCHAR(64) NOT NULL,
 `name` VARCHAR(160) NOT NULL,
 `concept_id` VARCHAR(191) NOT NULL,
 CONSTRAINT `knowledge_aliases_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_aliases_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_aliases_concept_id_fkey` FOREIGN KEY (`concept_id`) REFERENCES `knowledge_concepts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 UNIQUE INDEX `knowledge_aliases_identity_key` (`user_id`, `course_id`, `alias_key`),
 PRIMARY KEY (`id`),
 INDEX `knowledge_aliases_owner_course_idx` (`user_id`,`course_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_relations` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `from_id` VARCHAR(191) NOT NULL,
 `to_id` VARCHAR(191) NOT NULL,
 `type` VARCHAR(32) NOT NULL,
 CONSTRAINT `knowledge_relations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relations_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relations_from_id_fkey` FOREIGN KEY (`from_id`) REFERENCES `knowledge_concepts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_relations_to_id_fkey` FOREIGN KEY (`to_id`) REFERENCES `knowledge_concepts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY (`id`),
 INDEX `knowledge_relations_owner_course_idx` (`user_id`,`course_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_extraction_runs` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `document_id` VARCHAR(191) NOT NULL,
 `pipeline` VARCHAR(32) NOT NULL,
 `source_hash` VARCHAR(191) NOT NULL,
 `input_hash` VARCHAR(64) NOT NULL,
 `provider` VARCHAR(32) NOT NULL,
 `model` VARCHAR(191) NOT NULL,
 `status` VARCHAR(32) NOT NULL,
 `attempts` INTEGER NOT NULL DEFAULT 0,
 `result_count` INTEGER NULL,
 `lease_token` VARCHAR(64) NULL,
 `lease_until` DATETIME(3) NULL,
 `error_code` VARCHAR(64) NULL,
 `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `finished_at` DATETIME(3) NULL,
 CONSTRAINT `knowledge_extraction_runs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_extraction_runs_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_extraction_runs_document_id_fkey` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY (`id`),
 INDEX `knowledge_extraction_runs_owner_course_idx` (`user_id`,`course_id`),
 INDEX `knowledge_extraction_runs_pending_idx` (`status`,`lease_until`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_evidence` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `run_id` VARCHAR(191) NOT NULL,
 `concept_id` VARCHAR(191) NULL,
 `relation_id` VARCHAR(191) NULL,
 `chunk_id` VARCHAR(191) NOT NULL,
 `page` INTEGER NOT NULL,
 `quote` VARCHAR(400) NOT NULL,
 `confidence` VARCHAR(32) NOT NULL,
 CONSTRAINT `knowledge_evidence_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_evidence_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_evidence_run_id_fkey` FOREIGN KEY (`run_id`) REFERENCES `knowledge_extraction_runs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_evidence_concept_id_fkey` FOREIGN KEY (`concept_id`) REFERENCES `knowledge_concepts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_evidence_relation_id_fkey` FOREIGN KEY (`relation_id`) REFERENCES `knowledge_relations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_evidence_chunk_id_fkey` FOREIGN KEY (`chunk_id`) REFERENCES `document_chunks` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY (`id`),
 INDEX `knowledge_evidence_owner_course_idx` (`user_id`,`course_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `knowledge_learning_events` (
 `id` VARCHAR(191) NOT NULL,
 `user_id` VARCHAR(191) NOT NULL,
 `course_id` VARCHAR(191) NOT NULL,
 `run_id` VARCHAR(191) NOT NULL,
 `concept_id` VARCHAR(191) NOT NULL,
 `evidence_id` VARCHAR(191) NOT NULL,
 `kind` VARCHAR(32) NOT NULL,
 `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `verified` BOOLEAN NOT NULL DEFAULT 0,
 CONSTRAINT `knowledge_learning_events_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_learning_events_course_id_fkey` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_learning_events_run_id_fkey` FOREIGN KEY (`run_id`) REFERENCES `knowledge_extraction_runs` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_learning_events_concept_id_fkey` FOREIGN KEY (`concept_id`) REFERENCES `knowledge_concepts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT `knowledge_learning_events_evidence_id_fkey` FOREIGN KEY (`evidence_id`) REFERENCES `knowledge_evidence` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
 PRIMARY KEY (`id`),
 INDEX `knowledge_learning_events_owner_course_idx` (`user_id`,`course_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
