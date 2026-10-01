-- Migration 0010: session generation counter.
-- Password changes, role changes, deactivation, and archive increment this
-- value. JWTs carry the version they were issued with and are rejected when
-- it no longer matches.

ALTER TABLE `users` ADD COLUMN `token_version` int NOT NULL DEFAULT 0;
