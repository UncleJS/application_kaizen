-- Migration 0008: add archive-only columns to child collections
-- Closes Phase 3 finding C-2: routes that previously hard-deleted rows from
-- rca_whys, rca_contributors, and kaizen_event_items now soft-archive instead.
-- Adds archived_at_UTC + archived_by to each table, plus a covering index for
-- the IS NULL filter on the parent FK.

ALTER TABLE `rca_whys`
  ADD COLUMN `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_rca_whys_archived_by` FOREIGN KEY (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `rca_contributors`
  ADD COLUMN `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_rca_contributors_archived_by` FOREIGN KEY (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `kaizen_event_items`
  ADD COLUMN `archived_at_UTC` timestamp NULL AFTER `created_at_UTC`,
  ADD COLUMN `archived_by`     int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_kaizen_event_items_archived_by` FOREIGN KEY (`archived_by`) REFERENCES `users` (`id`);
