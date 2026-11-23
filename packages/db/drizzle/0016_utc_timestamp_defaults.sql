-- Migration 0016: column defaults use UTC_TIMESTAMP() instead of now().
-- Hand-written and idempotent: re-running sets the same defaults again.
-- Plain columns: ALTER COLUMN ... SET DEFAULT (metadata only).
-- updated_at_UTC columns: MODIFY, because ALTER COLUMN SET DEFAULT would drop
-- their ON UPDATE clause. ON UPDATE stays CURRENT_TIMESTAMP: MariaDB accepts
-- nothing else there. Every session runs with time_zone = '+00:00', so both
-- forms give the same UTC value.
-- Column list taken from information_schema after migrations 0000-0015.

ALTER TABLE `a3_reports`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `actions`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `audit_log`
  ALTER COLUMN `changed_at_UTC` SET DEFAULT (UTC_TIMESTAMP(3));

--> statement-breakpoint

ALTER TABLE `audit_runs`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `audit_run_items`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `audit_templates`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `audit_template_items`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `auth_attempts`
  ALTER COLUMN `last_attempt_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  ALTER COLUMN `window_start_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `benefits`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `items`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `kaizen_events`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `kaizen_event_items`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `kpis`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `kpi_entries`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `lkp_benefit_type`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_category`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_impact`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_item_type`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_likelihood`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_priority`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_rca_category`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_rca_method`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_role`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_status`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `lkp_s_pillar`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `lkp_vsm_edge_type`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `lkp_vsm_map_state`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `lkp_vsm_node_type`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `lkp_waste_type`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `process_areas`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `rca`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `rca_contributors`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `rca_whys`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `revoked_tokens`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  ALTER COLUMN `revoked_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `teams`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `tenants`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `tenant_users`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `users`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `vsm_edges`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP());

--> statement-breakpoint

ALTER TABLE `vsm_maps`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `vsm_nodes`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

--> statement-breakpoint

ALTER TABLE `waste_observations`
  ALTER COLUMN `created_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  ALTER COLUMN `observed_at_UTC` SET DEFAULT (UTC_TIMESTAMP()),
  MODIFY COLUMN `updated_at_UTC` timestamp NOT NULL DEFAULT (UTC_TIMESTAMP()) ON UPDATE CURRENT_TIMESTAMP;

