ALTER TABLE `courses`
  ADD COLUMN `canvas_current_grade` TEXT NULL,
  ADD COLUMN `canvas_grade_status` VARCHAR(20) NULL,
  ADD COLUMN `apply_assignment_group_weights` BOOLEAN NULL;

ALTER TABLE `assignments`
  ADD COLUMN `is_excused` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `omit_from_final_grade` BOOLEAN NOT NULL DEFAULT false;
