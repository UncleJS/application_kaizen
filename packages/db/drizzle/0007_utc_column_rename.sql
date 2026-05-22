-- Migration 0007: rename every UTC datetime column with _UTC suffix
-- Standards rule: every UTC datetime column must end with _UTC.
-- Uses MariaDB 10.5.2+ RENAME COLUMN (project runs mariadb:11), which is
-- metadata-only and preserves type, defaults, ON UPDATE, and indexes.
-- JS property names (createdAt, updatedAt, etc.) are unchanged — only the
-- underlying SQL column names move.

-- ─── tenants schema ─────────────────────────────────────────────────────────
ALTER TABLE `tenants`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `users`
  RENAME COLUMN `last_login_at` TO `last_login_at_UTC`,
  RENAME COLUMN `created_at`    TO `created_at_UTC`,
  RENAME COLUMN `updated_at`    TO `updated_at_UTC`,
  RENAME COLUMN `archived_at`   TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `tenant_users`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_role`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `teams`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `process_areas`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

-- ─── items schema ───────────────────────────────────────────────────────────
ALTER TABLE `items`
  RENAME COLUMN `due_date`    TO `due_date_UTC`,
  RENAME COLUMN `resolved_at` TO `resolved_at_UTC`,
  RENAME COLUMN `verified_at` TO `verified_at_UTC`,
  RENAME COLUMN `closed_at`   TO `closed_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `actions`
  RENAME COLUMN `due_date`     TO `due_date_UTC`,
  RENAME COLUMN `completed_at` TO `completed_at_UTC`,
  RENAME COLUMN `created_at`   TO `created_at_UTC`,
  RENAME COLUMN `updated_at`   TO `updated_at_UTC`,
  RENAME COLUMN `archived_at`  TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `rca`
  RENAME COLUMN `reviewed_at` TO `reviewed_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `rca_whys`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `rca_contributors`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `benefits`
  RENAME COLUMN `measurement_date` TO `measurement_date_UTC`,
  RENAME COLUMN `verified_at`      TO `verified_at_UTC`,
  RENAME COLUMN `created_at`       TO `created_at_UTC`,
  RENAME COLUMN `updated_at`       TO `updated_at_UTC`,
  RENAME COLUMN `archived_at`      TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `waste_observations`
  RENAME COLUMN `observed_at` TO `observed_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

-- ─── core schema ────────────────────────────────────────────────────────────
ALTER TABLE `audit_log`
  RENAME COLUMN `changed_at` TO `changed_at_UTC`;
--> statement-breakpoint

ALTER TABLE `revoked_tokens`
  RENAME COLUMN `expires_at`  TO `expires_at_UTC`,
  RENAME COLUMN `revoked_at`  TO `revoked_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `kaizen_events`
  RENAME COLUMN `start_date`  TO `start_date_UTC`,
  RENAME COLUMN `end_date`    TO `end_date_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `kaizen_event_items`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `a3_reports`
  RENAME COLUMN `approved_at` TO `approved_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `kpis`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `kpi_entries`
  RENAME COLUMN `recorded_at` TO `recorded_at_UTC`,
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `audit_templates`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `audit_template_items`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `audit_runs`
  RENAME COLUMN `scheduled_at` TO `scheduled_at_UTC`,
  RENAME COLUMN `conducted_at` TO `conducted_at_UTC`,
  RENAME COLUMN `created_at`   TO `created_at_UTC`,
  RENAME COLUMN `updated_at`   TO `updated_at_UTC`,
  RENAME COLUMN `archived_at`  TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `audit_run_items`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `vsm_maps`
  RENAME COLUMN `created_at`  TO `created_at_UTC`,
  RENAME COLUMN `updated_at`  TO `updated_at_UTC`,
  RENAME COLUMN `archived_at` TO `archived_at_UTC`;
--> statement-breakpoint

ALTER TABLE `vsm_nodes`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `vsm_edges`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_s_pillar`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_vsm_node_type`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_vsm_edge_type`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_vsm_map_state`
  RENAME COLUMN `created_at` TO `created_at_UTC`;
--> statement-breakpoint

-- ─── lookup tables (lkp_*) ──────────────────────────────────────────────────
ALTER TABLE `lkp_item_type`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_category`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_status`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_priority`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_impact`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_likelihood`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_rca_method`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_rca_category`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_benefit_type`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
--> statement-breakpoint

ALTER TABLE `lkp_waste_type`
  RENAME COLUMN `created_at` TO `created_at_UTC`,
  RENAME COLUMN `updated_at` TO `updated_at_UTC`;
