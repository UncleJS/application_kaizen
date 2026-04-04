-- Migration 0005: align lkp_s_pillar columns with current schema

ALTER TABLE `lkp_s_pillar`
  ADD COLUMN IF NOT EXISTS `is_active` boolean NOT NULL DEFAULT true;
--> statement-breakpoint

ALTER TABLE `lkp_s_pillar`
  ADD COLUMN IF NOT EXISTS `is_system` boolean NOT NULL DEFAULT true;
