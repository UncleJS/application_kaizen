-- One email may exist in more than one tenant. Item refs are unique per tenant.
-- Login attempts keep a single counter per IP and email.

DELETE a FROM `auth_attempts` a
INNER JOIN `auth_attempts` b
  ON a.ip_address = b.ip_address AND a.email = b.email AND a.id < b.id;

ALTER TABLE `users` DROP INDEX `users_email_unique`;
ALTER TABLE `users` ADD UNIQUE KEY `uq_email_tenant` (`email`, `tenant_id`);

ALTER TABLE `items` DROP INDEX `idx_items_ref`;
ALTER TABLE `items` ADD UNIQUE KEY `uq_items_ref` (`tenant_id`, `ref_number`);

ALTER TABLE `auth_attempts` DROP INDEX `idx_auth_attempts_key`;
ALTER TABLE `auth_attempts` ADD UNIQUE KEY `uq_auth_attempts_ip_email` (`ip_address`, `email`);
