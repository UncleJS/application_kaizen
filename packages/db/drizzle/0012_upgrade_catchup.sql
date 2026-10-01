-- Catch up databases that skipped 0008–0010 because their journal timestamps
-- are older than 0007. Every statement is idempotent and stands alone.

ALTER TABLE `rca_whys`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL,
  ADD COLUMN IF NOT EXISTS `archived_by` int NULL;
--> statement-breakpoint

ALTER TABLE `rca_contributors`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL,
  ADD COLUMN IF NOT EXISTS `archived_by` int NULL;
--> statement-breakpoint

ALTER TABLE `kaizen_event_items`
  ADD COLUMN IF NOT EXISTS `archived_at_UTC` timestamp NULL,
  ADD COLUMN IF NOT EXISTS `archived_by` int NULL;
--> statement-breakpoint

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `token_version` int NOT NULL DEFAULT 0;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `auth_attempts` (
  `id`                   bigint       AUTO_INCREMENT NOT NULL,
  `ip_address`           varchar(45)  NOT NULL,
  `email`                varchar(255) NOT NULL,
  `tenant_id`            int          NOT NULL,
  `window_start_UTC`     timestamp    NOT NULL DEFAULT (now()),
  `attempts`             int          NOT NULL DEFAULT 1,
  `last_attempt_at_UTC`  timestamp    NOT NULL DEFAULT (now()),
  `archived_at_UTC`      timestamp    NULL,
  CONSTRAINT `auth_attempts_id` PRIMARY KEY(`id`),
  UNIQUE KEY `uq_auth_attempts_ip_email` (`ip_address`, `email`)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_auth_attempts_window`
  ON `auth_attempts` (`window_start_UTC`);
--> statement-breakpoint

UPDATE `users` u
INNER JOIN `tenant_users` tu ON tu.user_id = u.id AND tu.archived_at_UTC IS NULL
INNER JOIN (
  SELECT `user_id`, MIN(`id`) AS `id`
  FROM `tenant_users`
  WHERE `archived_at_UTC` IS NULL
  GROUP BY `user_id`
) first_tu ON first_tu.id = tu.id
SET u.tenant_id = tu.tenant_id, u.role_id = tu.role_id
WHERE u.tenant_id IS NULL OR u.role_id IS NULL;
--> statement-breakpoint

UPDATE `users`
SET `email` = LEFT(CONCAT('a', `id`, '.', `email`), 255)
WHERE `archived_at_UTC` IS NOT NULL
  AND `email` NOT LIKE CONCAT('a', `id`, '.%');
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS `idx_users_tenant` ON `users` (`tenant_id`);
