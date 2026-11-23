-- Migration 0008: add archive-only columns to child collections
-- Closes Phase 3 finding C-2: routes that previously hard-deleted rows from
-- rca_whys, rca_contributors, and kaizen_event_items now soft-archive instead.
-- Adds archived_at_UTC + archived_by to each table.
--
-- Idempotent (IF NOT EXISTS): the journal timestamps of 0008-0010 were made
-- monotonic, so a database that already ran this file may run it again.

ALTER TABLE `rca_whys`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN IF NOT EXISTS `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_rca_whys_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `rca_contributors`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN IF NOT EXISTS `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_rca_contributors_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `kaizen_event_items`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN IF NOT EXISTS `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_kaizen_event_items_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
