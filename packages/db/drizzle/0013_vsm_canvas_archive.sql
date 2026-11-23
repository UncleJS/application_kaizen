-- Migration 0013: archive VSM canvas rows instead of deleting them.
-- PUT /vsm/:id/canvas now archives the previous nodes and edges; reads filter
-- on archived_at_UTC IS NULL. Idempotent.

ALTER TABLE `vsm_nodes`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL,
  ADD COLUMN IF NOT EXISTS `archived_by`     int       NULL,
  ADD CONSTRAINT `fk_vsm_nodes_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

ALTER TABLE `vsm_edges`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL,
  ADD COLUMN IF NOT EXISTS `archived_by`     int       NULL,
  ADD CONSTRAINT `fk_vsm_edges_archived_by` FOREIGN KEY IF NOT EXISTS (`archived_by`) REFERENCES `users` (`id`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_vsm_nodes_map_active` ON `vsm_nodes` (`map_id`, `archived_at_UTC`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_vsm_edges_map_active` ON `vsm_edges` (`map_id`, `archived_at_UTC`);
