-- Migration: add DB-backed JWT denylist for real logout

CREATE TABLE IF NOT EXISTS `revoked_tokens` (
  `id` bigint AUTO_INCREMENT NOT NULL,
  `jti` varchar(128) NOT NULL,
  `user_id` int NOT NULL,
  `tenant_id` int NOT NULL,
  `expires_at` timestamp NOT NULL,
  `revoked_at` timestamp NOT NULL DEFAULT (now()),
  `reason` varchar(64),
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `archived_at` timestamp,
  `archived_by` int,
  CONSTRAINT `revoked_tokens_id` PRIMARY KEY(`id`),
  CONSTRAINT `uq_revoked_tokens_jti` UNIQUE(`jti`)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_revoked_tokens_exp` ON `revoked_tokens` (`expires_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_revoked_tokens_tenant` ON `revoked_tokens` (`tenant_id`,`user_id`,`revoked_at`);
