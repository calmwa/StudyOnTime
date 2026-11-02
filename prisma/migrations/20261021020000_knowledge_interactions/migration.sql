ALTER TABLE `study_conversations` ADD COLUMN `knowledge_tracked_revision` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `knowledge_learning_events`
 ADD COLUMN `conversation_id` VARCHAR(191) NULL,
 ADD COLUMN `message_id` VARCHAR(191) NULL,
 ADD COLUMN `origin_kind` VARCHAR(32) NULL,
 ADD INDEX `knowledge_learning_events_conversation_idx` (`conversation_id`),
 ADD CONSTRAINT `knowledge_learning_events_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `study_conversations` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
