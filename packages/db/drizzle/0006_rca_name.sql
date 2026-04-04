-- Migration 0006: add explicit RCA name field

ALTER TABLE `rca`
  ADD COLUMN IF NOT EXISTS `name` varchar(160) NULL AFTER `item_id`;
--> statement-breakpoint

UPDATE `rca`
SET `name` = COALESCE(
  NULLIF(TRIM(SUBSTRING(`problem_statement`, 1, 160)), ''),
  CONCAT('RCA #', `id`)
)
WHERE `name` IS NULL OR TRIM(`name`) = '';
--> statement-breakpoint

ALTER TABLE `rca`
  MODIFY COLUMN `name` varchar(160) NOT NULL;
