-- Migration 0014: one row per (run, checklist item).
-- Concurrent backfills could insert the same template item twice. Keep the
-- lowest id, carry over any score/note/photo it lacks from a duplicate, then
-- remove the duplicates and add the unique index the API's INSERT IGNORE
-- relies on. The DELETE runs here, under the migration user, never in the API.

UPDATE `audit_run_items` keep_row
INNER JOIN (
  SELECT `run_id`, `template_item_id`, MIN(`id`) AS `keep_id`
  FROM `audit_run_items`
  GROUP BY `run_id`, `template_item_id`
  HAVING COUNT(*) > 1
) dup_group ON dup_group.keep_id = keep_row.id
INNER JOIN `audit_run_items` dup
  ON dup.run_id = keep_row.run_id
 AND dup.template_item_id = keep_row.template_item_id
 AND dup.id > keep_row.id
SET keep_row.score     = COALESCE(keep_row.score, dup.score),
    keep_row.note      = COALESCE(keep_row.note, dup.note),
    keep_row.photo_url = COALESCE(keep_row.photo_url, dup.photo_url);
--> statement-breakpoint

DELETE dup FROM `audit_run_items` dup
INNER JOIN `audit_run_items` keep_row
  ON keep_row.run_id = dup.run_id
 AND keep_row.template_item_id = dup.template_item_id
 AND keep_row.id < dup.id;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS `uq_audit_run_items_run_item`
  ON `audit_run_items` (`run_id`, `template_item_id`);
