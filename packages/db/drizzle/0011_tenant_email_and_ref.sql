-- One email may exist in more than one tenant. Item refs are unique per tenant.
-- Each statement is separate: the MySQL migrator prepares one statement at a time.
-- auth_attempts is intentionally untouched here. Databases that skipped 0009
-- do not have that table yet; 0012 creates it in its final shape.

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `tenant_id` int NULL;
--> statement-breakpoint

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `role_id` int NULL;
--> statement-breakpoint

ALTER TABLE `users` DROP INDEX IF EXISTS `users_email_unique`;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS `uq_email_tenant` ON `users` (`email`, `tenant_id`);
--> statement-breakpoint

ALTER TABLE `items` DROP INDEX IF EXISTS `idx_items_ref`;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS `uq_items_ref` ON `items` (`tenant_id`, `ref_number`);
