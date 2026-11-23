-- Migration 0010: session generation counter.
-- Password changes, role changes, deactivation, and archive increment this
-- value. JWTs carry the version they were issued with and are rejected when
-- it no longer matches.
-- Idempotent: see the note in 0008.

ALTER TABLE `users` ADD COLUMN IF NOT EXISTS `token_version` int NOT NULL DEFAULT 0;
