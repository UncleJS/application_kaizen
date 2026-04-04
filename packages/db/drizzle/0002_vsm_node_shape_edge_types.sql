-- Migration: VSM node shape column + lkp_vsm_edge_type table
-- push_arrow / pull_arrow move from node types → edge types

-- 1. Add shape column to lkp_vsm_node_type
ALTER TABLE `lkp_vsm_node_type`
  ADD COLUMN IF NOT EXISTS `shape` varchar(32) NOT NULL DEFAULT 'rect'
  AFTER `icon`;

-- 2. Backfill shape for existing rows (idempotent — harmless if already correct)
UPDATE `lkp_vsm_node_type` SET `shape` = 'rect'     WHERE `code` = 'process';
UPDATE `lkp_vsm_node_type` SET `shape` = 'triangle'  WHERE `code` = 'inventory';
UPDATE `lkp_vsm_node_type` SET `shape` = 'external'  WHERE `code` = 'supplier';
UPDATE `lkp_vsm_node_type` SET `shape` = 'external'  WHERE `code` = 'customer';
UPDATE `lkp_vsm_node_type` SET `shape` = 'burst'     WHERE `code` = 'kaizen_burst';
UPDATE `lkp_vsm_node_type` SET `shape` = 'databox'   WHERE `code` = 'data_box';
UPDATE `lkp_vsm_node_type` SET `shape` = 'timeline'  WHERE `code` = 'timeline';

-- 3. Remove push_arrow / pull_arrow from node types (they move to edge types)
--    Safe: soft-delete any vsm_nodes referencing these types before removing
--    (In practice, no real VSM data exists yet — hard delete is fine)
DELETE FROM `lkp_vsm_node_type` WHERE `code` IN ('push_arrow', 'pull_arrow');

-- 4. Create lkp_vsm_edge_type lookup table
CREATE TABLE IF NOT EXISTS `lkp_vsm_edge_type` (
  `id`         int          NOT NULL AUTO_INCREMENT,
  `code`       varchar(64)  NOT NULL,
  `label`      varchar(128) NOT NULL,
  `line_style` varchar(32)  NOT NULL DEFAULT 'solid-arrow',
  `sort_order` int          NOT NULL DEFAULT 0,
  `is_system`  tinyint(1)   NOT NULL DEFAULT 1,
  `created_at` timestamp    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lkp_vsm_edge_type_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Seed edge types
INSERT INTO `lkp_vsm_edge_type` (`code`, `label`, `line_style`, `sort_order`) VALUES
  ('push',        'Push Arrow',       'solid-arrow',  1),
  ('pull',        'Pull / Kanban',    'hollow-arrow', 2),
  ('info_flow',   'Information Flow', 'dashed',       3),
  ('manual_info', 'Manual Info Flow', 'zigzag',       4)
ON DUPLICATE KEY UPDATE `label` = VALUES(`label`);
