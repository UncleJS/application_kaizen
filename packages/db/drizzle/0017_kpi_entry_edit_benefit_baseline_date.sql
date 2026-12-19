-- Migration 0017: editable KPI entries and a separate benefit baseline date.
-- Hand-written and idempotent (IF NOT EXISTS, guarded UPDATE), so a database
-- that already ran this file may run it again. No DELETE: archive-only.
--
-- 1. kpi_entries gains updated_at_UTC / updated_by (PATCH /kpis/:id/entries/:entryId
--    with expectedUpdatedAt) and archived_by (DELETE archives the entry).
--    updated_at_UTC uses the same default/ON UPDATE form as migration 0016.
-- 2. benefits gains baseline_date_UTC: the day the baseline was measured.
--    measurement_date_UTC now means the day the actual value was measured.
--    Date-only values are stored as noon UTC, like measurement_date_UTC.

ALTER TABLE `kpi_entries`
  ADD COLUMN IF NOT EXISTS `updated_by`     int       NULL AFTER `created_at_UTC`,
  ADD COLUMN IF NOT EXISTS `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP AFTER `updated_by`,
  ADD COLUMN IF NOT EXISTS `archived_by`    int       NULL AFTER `archived_at_UTC`,
  ADD CONSTRAINT `fk_kpi_entries_updated_by`  FOREIGN KEY IF NOT EXISTS (`updated_by`)  REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_kpi_entries_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `benefits`
  ADD COLUMN IF NOT EXISTS `baseline_date_UTC` timestamp NULL DEFAULT NULL AFTER `actual_value`;
--> statement-breakpoint

-- Before this migration a benefit had one date that the edit form reused for
-- baseline and actual. When no actual value has been entered yet, that date
-- can only be the baseline date: move it. Rows with an actual keep it as the
-- actual's measurement date. Re-running is a no-op (measurement_date_UTC is
-- NULL on moved rows, and baseline_date_UTC IS NULL guards the rest).
UPDATE `benefits`
SET `baseline_date_UTC`    = `measurement_date_UTC`,
    `measurement_date_UTC` = NULL,
    `updated_at_UTC`       = `updated_at_UTC`
WHERE `measurement_date_UTC` IS NOT NULL
  AND `baseline_date_UTC` IS NULL
  AND (`actual_value` IS NULL OR TRIM(`actual_value`) = '');
