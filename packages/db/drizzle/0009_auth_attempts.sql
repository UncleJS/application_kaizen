-- Migration 0009: add DB-backed login rate limiter (auth_attempts table).
-- Replaces the in-memory Map in apps/api/src/routes/auth.ts so the limit
-- survives container restarts and is consistent across multiple API replicas.
-- Archive-only: rows are never hard-deleted; cleanup soft-archives stale rows.

CREATE TABLE IF NOT EXISTS `auth_attempts` (
  `id`                   bigint       AUTO_INCREMENT NOT NULL,
  `ip_address`           varchar(45)  NOT NULL,
  `email`                varchar(255) NOT NULL,
  `tenant_id`            int          NOT NULL,
  `window_start_UTC`     timestamp    NOT NULL DEFAULT (now()),
  `attempts`             int          NOT NULL DEFAULT 1,
  `last_attempt_at_UTC`  timestamp    NOT NULL DEFAULT (now()),
  `archived_at_UTC`      timestamp    NULL,
  CONSTRAINT `auth_attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_auth_attempts_key`
  ON `auth_attempts` (`ip_address`, `email`, `tenant_id`, `window_start_UTC`);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_auth_attempts_window`
  ON `auth_attempts` (`window_start_UTC`);
