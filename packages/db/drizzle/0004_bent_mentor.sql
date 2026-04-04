-- Migration 0004: add foreign key constraints for core multi-tenant integrity

ALTER TABLE `tenant_users` ADD CONSTRAINT `fk_tenant_users_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `tenant_users` ADD CONSTRAINT `fk_tenant_users_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `tenant_users` ADD CONSTRAINT `fk_tenant_users_role` FOREIGN KEY (`role_id`) REFERENCES `lkp_role`(`id`);
--> statement-breakpoint

ALTER TABLE `teams` ADD CONSTRAINT `fk_teams_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `teams` ADD CONSTRAINT `fk_teams_leader` FOREIGN KEY (`leader_id`) REFERENCES `users`(`id`);
--> statement-breakpoint

ALTER TABLE `process_areas` ADD CONSTRAINT `fk_process_areas_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint

ALTER TABLE `items` ADD CONSTRAINT `fk_items_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_item_type` FOREIGN KEY (`item_type_id`) REFERENCES `lkp_item_type`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_category` FOREIGN KEY (`category_id`) REFERENCES `lkp_category`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_priority` FOREIGN KEY (`priority_id`) REFERENCES `lkp_priority`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_impact` FOREIGN KEY (`impact_id`) REFERENCES `lkp_impact`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_likelihood` FOREIGN KEY (`likelihood_id`) REFERENCES `lkp_likelihood`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_team` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`);
--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `fk_items_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint

ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_item` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_priority` FOREIGN KEY (`priority_id`) REFERENCES `lkp_priority`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `actions` ADD CONSTRAINT `fk_actions_team` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`);
--> statement-breakpoint

ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_item` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_method` FOREIGN KEY (`method_id`) REFERENCES `lkp_rca_method`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `rca` ADD CONSTRAINT `fk_rca_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `rca_whys` ADD CONSTRAINT `fk_rca_whys_rca` FOREIGN KEY (`rca_id`) REFERENCES `rca`(`id`);
--> statement-breakpoint
ALTER TABLE `rca_contributors` ADD CONSTRAINT `fk_rca_contrib_rca` FOREIGN KEY (`rca_id`) REFERENCES `rca`(`id`);
--> statement-breakpoint
ALTER TABLE `rca_contributors` ADD CONSTRAINT `fk_rca_contrib_category` FOREIGN KEY (`category_id`) REFERENCES `lkp_rca_category`(`id`);
--> statement-breakpoint

ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_item` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_type` FOREIGN KEY (`benefit_type_id`) REFERENCES `lkp_benefit_type`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `benefits` ADD CONSTRAINT `fk_benefits_verified_by` FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`);
--> statement-breakpoint

ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_type` FOREIGN KEY (`waste_type_id`) REFERENCES `lkp_waste_type`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_linked_item` FOREIGN KEY (`linked_item_id`) REFERENCES `items`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `waste_observations` ADD CONSTRAINT `fk_waste_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);

--> statement-breakpoint
ALTER TABLE `audit_log` ADD CONSTRAINT `fk_audit_log_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_log` ADD CONSTRAINT `fk_audit_log_changed_by` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `revoked_tokens` ADD CONSTRAINT `fk_revoked_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `revoked_tokens` ADD CONSTRAINT `fk_revoked_tokens_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);

--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_team` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_events` ADD CONSTRAINT `fk_kaizen_events_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_event_items` ADD CONSTRAINT `fk_kaizen_event_items_event` FOREIGN KEY (`event_id`) REFERENCES `kaizen_events`(`id`);
--> statement-breakpoint
ALTER TABLE `kaizen_event_items` ADD CONSTRAINT `fk_kaizen_event_items_item` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`);

--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_item` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_event` FOREIGN KEY (`event_id`) REFERENCES `kaizen_events`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `a3_reports` ADD CONSTRAINT `fk_a3_reports_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`);

--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_team` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`);
--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kpis` ADD CONSTRAINT `fk_kpis_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `kpi_entries` ADD CONSTRAINT `fk_kpi_entries_kpi` FOREIGN KEY (`kpi_id`) REFERENCES `kpis`(`id`);
--> statement-breakpoint
ALTER TABLE `kpi_entries` ADD CONSTRAINT `fk_kpi_entries_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `kpi_entries` ADD CONSTRAINT `fk_kpi_entries_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);

--> statement-breakpoint
ALTER TABLE `audit_templates` ADD CONSTRAINT `fk_audit_templates_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_templates` ADD CONSTRAINT `fk_audit_templates_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_templates` ADD CONSTRAINT `fk_audit_templates_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_templates` ADD CONSTRAINT `fk_audit_templates_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_template_items` ADD CONSTRAINT `fk_audit_template_items_template` FOREIGN KEY (`template_id`) REFERENCES `audit_templates`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_template_items` ADD CONSTRAINT `fk_audit_template_items_pillar` FOREIGN KEY (`s_pillar_id`) REFERENCES `lkp_s_pillar`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_template` FOREIGN KEY (`template_id`) REFERENCES `audit_templates`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_status` FOREIGN KEY (`status_id`) REFERENCES `lkp_status`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_runs` ADD CONSTRAINT `fk_audit_runs_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_run_items` ADD CONSTRAINT `fk_audit_run_items_run` FOREIGN KEY (`run_id`) REFERENCES `audit_runs`(`id`);
--> statement-breakpoint
ALTER TABLE `audit_run_items` ADD CONSTRAINT `fk_audit_run_items_template_item` FOREIGN KEY (`template_item_id`) REFERENCES `audit_template_items`(`id`);

--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_area` FOREIGN KEY (`area_id`) REFERENCES `process_areas`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_state` FOREIGN KEY (`state_id`) REFERENCES `lkp_vsm_map_state`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_assigned_to` FOREIGN KEY (`assigned_to`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_created_by` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_maps` ADD CONSTRAINT `fk_vsm_maps_updated_by` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_nodes` ADD CONSTRAINT `fk_vsm_nodes_map` FOREIGN KEY (`map_id`) REFERENCES `vsm_maps`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_nodes` ADD CONSTRAINT `fk_vsm_nodes_type` FOREIGN KEY (`node_type_id`) REFERENCES `lkp_vsm_node_type`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_edges` ADD CONSTRAINT `fk_vsm_edges_map` FOREIGN KEY (`map_id`) REFERENCES `vsm_maps`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_edges` ADD CONSTRAINT `fk_vsm_edges_source` FOREIGN KEY (`source_id`) REFERENCES `vsm_nodes`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_edges` ADD CONSTRAINT `fk_vsm_edges_target` FOREIGN KEY (`target_id`) REFERENCES `vsm_nodes`(`id`);
--> statement-breakpoint
ALTER TABLE `vsm_edges` ADD CONSTRAINT `fk_vsm_edges_type` FOREIGN KEY (`edge_type_id`) REFERENCES `lkp_vsm_edge_type`(`id`);
