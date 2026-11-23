-- Migration 0015: RCA method / category codes are unique per tenant.
-- 0001 made `code` globally unique, so two tenants could not both add a
-- custom code such as 'a3'. Use the same generated tenant_key column as the
-- other tenant lookups (NULL tenant_id folds to 0 so system codes stay unique).
-- Codes are globally unique before this runs, so no rows need merging.

ALTER TABLE `lkp_rca_method`
  ADD COLUMN IF NOT EXISTS `tenant_key` int AS (IFNULL(`tenant_id`, 0)) STORED;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS `uq_lkp_rca_method_tenant_key`
  ON `lkp_rca_method` (`tenant_key`, `code`);
--> statement-breakpoint

ALTER TABLE `lkp_rca_method` DROP INDEX IF EXISTS `uq_lkp_rca_method_code`;
--> statement-breakpoint

ALTER TABLE `lkp_rca_category`
  ADD COLUMN IF NOT EXISTS `tenant_key` int AS (IFNULL(`tenant_id`, 0)) STORED;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS `uq_lkp_rca_category_tenant_key`
  ON `lkp_rca_category` (`tenant_key`, `code`);
--> statement-breakpoint

ALTER TABLE `lkp_rca_category` DROP INDEX IF EXISTS `uq_lkp_rca_category_code`;
