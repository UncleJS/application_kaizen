-- One email may exist in more than one tenant. Item refs are unique per tenant.
-- Login attempts keep a single counter per IP and email.
-- Each statement is separate: the MySQL migrator prepares one statement at a time.

DELETE a FROM `auth_attempts` a
INNER JOIN `auth_attempts` b
  ON a.ip_address = b.ip_address AND a.email = b.email AND a.id < b.id;
--> statement-breakpoint

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `tenant_id` int NULL;
--> statement-breakpoint

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `role_id` int NULL;
--> statement-breakpoint

ALTER TABLE `users` DROP INDEX `users_email_unique`;
--> statement-breakpoint

ALTER TABLE `users` ADD UNIQUE KEY `uq_email_tenant` (`email`, `tenant_id`);
--> statement-breakpoint

ALTER TABLE `items` DROP INDEX `idx_items_ref`;
--> statement-breakpoint

ALTER TABLE `items` ADD UNIQUE KEY `uq_items_ref` (`tenant_id`, `ref_number`);
--> statement-breakpoint

ALTER TABLE `auth_attempts` DROP INDEX `idx_auth_attempts_key`;
--> statement-breakpoint

ALTER TABLE `auth_attempts` ADD UNIQUE KEY `uq_auth_attempts_ip_email` (`ip_address`, `email`);
