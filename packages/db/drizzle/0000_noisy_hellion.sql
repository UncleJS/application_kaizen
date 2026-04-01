CREATE TABLE `a3_reports` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`item_id` bigint,
	`event_id` bigint,
	`title` varchar(512) NOT NULL,
	`status_id` int NOT NULL,
	`background` text,
	`current_state` text,
	`goal` text,
	`root_cause_summary` text,
	`countermeasures` text,
	`implementation_plan` text,
	`results` text,
	`follow_up` text,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`approved_by` int,
	`approved_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `a3_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `actions` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`item_id` bigint NOT NULL,
	`rca_id` bigint,
	`title` varchar(512) NOT NULL,
	`description` text,
	`status_id` int NOT NULL,
	`priority_id` int,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`team_id` int,
	`due_date` timestamp,
	`completed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`entity_type` varchar(64) NOT NULL,
	`entity_id` bigint NOT NULL,
	`action` varchar(32) NOT NULL,
	`changed_by` int NOT NULL,
	`changed_at` timestamp(3) NOT NULL DEFAULT (now()),
	`old_values` json,
	`new_values` json,
	`diff` json,
	`ip_address` varchar(45),
	`user_agent` varchar(255),
	`session_id` varchar(128),
	`note` text,
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_run_items` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`run_id` bigint NOT NULL,
	`template_item_id` int NOT NULL,
	`score` int,
	`note` text,
	`photo_url` varchar(512),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `audit_run_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_runs` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`template_id` int NOT NULL,
	`area_id` int,
	`status_id` int NOT NULL,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`scheduled_at` timestamp,
	`conducted_at` timestamp,
	`total_score` int,
	`max_score` int,
	`notes` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `audit_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_template_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`template_id` int NOT NULL,
	`s_pillar_id` int NOT NULL,
	`question` text NOT NULL,
	`guidance` text,
	`max_score` int NOT NULL DEFAULT 5,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_template_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_templates` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`area_id` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_by` int NOT NULL,
	`updated_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `audit_templates_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `benefits` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`item_id` bigint NOT NULL,
	`benefit_type_id` int NOT NULL,
	`description` text,
	`unit` varchar(64),
	`baseline_value` varchar(64),
	`target_value` varchar(64),
	`actual_value` varchar(64),
	`measurement_date` timestamp,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`verified_by` int,
	`verified_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `benefits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`ref_number` varchar(32) NOT NULL,
	`title` varchar(512) NOT NULL,
	`description` text,
	`item_type_id` int NOT NULL,
	`category_id` int,
	`status_id` int NOT NULL,
	`priority_id` int,
	`impact_id` int,
	`likelihood_id` int,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`team_id` int,
	`area_id` int,
	`due_date` timestamp,
	`resolved_at` timestamp,
	`verified_at` timestamp,
	`closed_at` timestamp,
	`risk_score` int,
	`parent_id` bigint,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kaizen_event_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`event_id` bigint NOT NULL,
	`item_id` bigint NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `kaizen_event_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kaizen_events` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`title` varchar(512) NOT NULL,
	`description` text,
	`area_id` int,
	`team_id` int,
	`status_id` int NOT NULL,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`start_date` timestamp,
	`end_date` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `kaizen_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kpi_entries` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`kpi_id` int NOT NULL,
	`tenant_id` int NOT NULL,
	`value` varchar(64) NOT NULL,
	`note` text,
	`recorded_at` timestamp NOT NULL,
	`created_by` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`archived_at` timestamp,
	CONSTRAINT `kpi_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `kpis` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`area_id` int,
	`team_id` int,
	`name` varchar(255) NOT NULL,
	`description` text,
	`unit` varchar(64),
	`target_value` varchar(64),
	`baseline_value` varchar(64),
	`direction` varchar(32) NOT NULL DEFAULT 'higher_better',
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `kpis_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_benefit_type` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`unit_examples` varchar(255),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_benefit_type_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_category` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`icon` varchar(64),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_category_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_impact` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_impact_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_impact_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_item_type` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`icon` varchar(64),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_item_type_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_likelihood` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_likelihood_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_likelihood_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_priority` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`icon` varchar(64),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_priority_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_priority_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_rca_category` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_rca_category_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_rca_method` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_rca_method_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_role` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_role_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_role_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_s_pillar` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lkp_s_pillar_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_s_pillar_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_status` (
	`id` int AUTO_INCREMENT NOT NULL,
	`entity_type` varchar(64) NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`description` text,
	`color` varchar(16),
	`icon` varchar(64),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_status_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lkp_vsm_map_state` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`label` varchar(128) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lkp_vsm_map_state_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_vsm_map_state_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_vsm_node_type` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`icon` varchar(64),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `lkp_vsm_node_type_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_vsm_node_type_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lkp_waste_type` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(64) NOT NULL,
	`label` varchar(128) NOT NULL,
	`three_m` varchar(16) NOT NULL,
	`description` text,
	`color` varchar(16),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `lkp_waste_type_id` PRIMARY KEY(`id`),
	CONSTRAINT `lkp_waste_type_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `process_areas` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`parent_id` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `process_areas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rca` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`item_id` bigint NOT NULL,
	`problem_statement` text NOT NULL,
	`method_id` int NOT NULL,
	`status_id` int NOT NULL,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`reviewed_by` int,
	`reviewed_at` timestamp,
	`notes` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `rca_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rca_contributors` (
	`id` int AUTO_INCREMENT NOT NULL,
	`rca_id` bigint NOT NULL,
	`category_id` int NOT NULL,
	`factor` text NOT NULL,
	`is_root_cause` boolean NOT NULL DEFAULT false,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rca_contributors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rca_whys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`rca_id` bigint NOT NULL,
	`step` int NOT NULL,
	`why` text NOT NULL,
	`because` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rca_whys_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `teams` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`leader_id` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `teams_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tenant_users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`user_id` int NOT NULL,
	`role_id` int NOT NULL,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	CONSTRAINT `tenant_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tenant_user` UNIQUE(`tenant_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(128) NOT NULL,
	`logo_url` varchar(512),
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `tenants_id` PRIMARY KEY(`id`),
	CONSTRAINT `tenants_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`first_name` varchar(128) NOT NULL,
	`last_name` varchar(128) NOT NULL,
	`is_super_admin` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`last_login_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `vsm_edges` (
	`id` int AUTO_INCREMENT NOT NULL,
	`map_id` bigint NOT NULL,
	`source_id` int NOT NULL,
	`target_id` int NOT NULL,
	`edge_type_id` int,
	`label` varchar(128),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `vsm_edges_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vsm_maps` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` text,
	`area_id` int,
	`state_id` int NOT NULL,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `vsm_maps_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vsm_nodes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`map_id` bigint NOT NULL,
	`node_type_id` int NOT NULL,
	`label` varchar(255) NOT NULL,
	`position_x` int NOT NULL,
	`position_y` int NOT NULL,
	`cycle_time` varchar(64),
	`lead_time` varchar(64),
	`inventory` varchar(64),
	`operators` int,
	`metadata` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vsm_nodes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `waste_observations` (
	`id` bigint AUTO_INCREMENT NOT NULL,
	`tenant_id` int NOT NULL,
	`waste_type_id` int NOT NULL,
	`area_id` int,
	`description` text NOT NULL,
	`status_id` int NOT NULL,
	`linked_item_id` bigint,
	`assigned_to` int NOT NULL,
	`created_by` int NOT NULL,
	`updated_by` int,
	`observed_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`archived_at` timestamp,
	`archived_by` int,
	CONSTRAINT `waste_observations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `idx_a3_tenant` ON `a3_reports` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_a3_item` ON `a3_reports` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_a3_event` ON `a3_reports` (`event_id`);--> statement-breakpoint
CREATE INDEX `idx_actions_tenant` ON `actions` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_actions_item` ON `actions` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_actions_assigned` ON `actions` (`tenant_id`,`assigned_to`);--> statement-breakpoint
CREATE INDEX `idx_actions_status` ON `actions` (`tenant_id`,`status_id`);--> statement-breakpoint
CREATE INDEX `idx_actions_due` ON `actions` (`tenant_id`,`due_date`);--> statement-breakpoint
CREATE INDEX `idx_audit_entity` ON `audit_log` (`tenant_id`,`entity_type`,`entity_id`,`changed_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_user` ON `audit_log` (`tenant_id`,`changed_by`,`changed_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_time` ON `audit_log` (`tenant_id`,`changed_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_action` ON `audit_log` (`tenant_id`,`action`,`changed_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_run_items_run` ON `audit_run_items` (`run_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_runs_tenant` ON `audit_runs` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_runs_template` ON `audit_runs` (`template_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_runs_area` ON `audit_runs` (`tenant_id`,`area_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_tmpl_items_tmpl` ON `audit_template_items` (`template_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_tmpl_tenant` ON `audit_templates` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_benefits_tenant` ON `benefits` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_benefits_item` ON `benefits` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_items_tenant` ON `items` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_items_status` ON `items` (`tenant_id`,`status_id`);--> statement-breakpoint
CREATE INDEX `idx_items_assigned` ON `items` (`tenant_id`,`assigned_to`);--> statement-breakpoint
CREATE INDEX `idx_items_team` ON `items` (`tenant_id`,`team_id`);--> statement-breakpoint
CREATE INDEX `idx_items_area` ON `items` (`tenant_id`,`area_id`);--> statement-breakpoint
CREATE INDEX `idx_items_type` ON `items` (`tenant_id`,`item_type_id`);--> statement-breakpoint
CREATE INDEX `idx_items_due` ON `items` (`tenant_id`,`due_date`);--> statement-breakpoint
CREATE INDEX `idx_items_ref` ON `items` (`tenant_id`,`ref_number`);--> statement-breakpoint
CREATE INDEX `idx_kei_event` ON `kaizen_event_items` (`event_id`);--> statement-breakpoint
CREATE INDEX `idx_kei_item` ON `kaizen_event_items` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_kaizen_events_tenant` ON `kaizen_events` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_kaizen_events_assigned` ON `kaizen_events` (`tenant_id`,`assigned_to`);--> statement-breakpoint
CREATE INDEX `idx_kpi_entries_kpi` ON `kpi_entries` (`kpi_id`,`recorded_at`);--> statement-breakpoint
CREATE INDEX `idx_kpi_entries_tenant` ON `kpi_entries` (`tenant_id`,`recorded_at`);--> statement-breakpoint
CREATE INDEX `idx_kpis_tenant` ON `kpis` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_kpis_area` ON `kpis` (`tenant_id`,`area_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_benefit_type_tenant` ON `lkp_benefit_type` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_category_tenant` ON `lkp_category` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_category_code` ON `lkp_category` (`code`);--> statement-breakpoint
CREATE INDEX `idx_lkp_item_type_tenant` ON `lkp_item_type` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_item_type_code` ON `lkp_item_type` (`code`);--> statement-breakpoint
CREATE INDEX `idx_lkp_rca_category_tenant` ON `lkp_rca_category` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_rca_method_tenant` ON `lkp_rca_method` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_lkp_status_entity` ON `lkp_status` (`entity_type`);--> statement-breakpoint
CREATE INDEX `idx_lkp_status_code` ON `lkp_status` (`entity_type`,`code`);--> statement-breakpoint
CREATE INDEX `idx_process_areas_tenant` ON `process_areas` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_process_areas_parent` ON `process_areas` (`parent_id`);--> statement-breakpoint
CREATE INDEX `idx_rca_tenant` ON `rca` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_rca_item` ON `rca` (`item_id`);--> statement-breakpoint
CREATE INDEX `idx_rca_assigned` ON `rca` (`tenant_id`,`assigned_to`);--> statement-breakpoint
CREATE INDEX `idx_rca_contrib_rca` ON `rca_contributors` (`rca_id`);--> statement-breakpoint
CREATE INDEX `idx_rca_whys_rca` ON `rca_whys` (`rca_id`);--> statement-breakpoint
CREATE INDEX `idx_teams_tenant` ON `teams` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_tenant_users_tenant` ON `tenant_users` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_tenant_users_user` ON `tenant_users` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_vsm_edges_map` ON `vsm_edges` (`map_id`);--> statement-breakpoint
CREATE INDEX `idx_vsm_tenant` ON `vsm_maps` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_vsm_nodes_map` ON `vsm_nodes` (`map_id`);--> statement-breakpoint
CREATE INDEX `idx_waste_tenant` ON `waste_observations` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `idx_waste_type` ON `waste_observations` (`tenant_id`,`waste_type_id`);--> statement-breakpoint
CREATE INDEX `idx_waste_area` ON `waste_observations` (`tenant_id`,`area_id`);--> statement-breakpoint
CREATE INDEX `idx_waste_assigned` ON `waste_observations` (`tenant_id`,`assigned_to`);