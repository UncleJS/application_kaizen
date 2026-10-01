-- One email may exist in more than one tenant. Item refs are unique per tenant.
-- Each statement is separate: the MySQL migrator prepares one statement at a time.
-- auth_attempts is intentionally untouched here. Databases that skipped 0009
-- do not have that table yet; 0012 creates it in its final shape.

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
