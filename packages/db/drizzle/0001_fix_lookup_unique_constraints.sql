-- Migration 0001: Fix duplicate lookup values
-- 1. Deduplicate rows keeping the lowest id per (code) or (entity_type, code)
-- 2. Add UNIQUE constraints so re-running the seed is truly idempotent

-- ─── lkp_item_type: dedup by code, keep lowest id ────────────────────────────
DELETE t1 FROM lkp_item_type t1
  INNER JOIN lkp_item_type t2
  ON t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_item_type_code
  ON lkp_item_type (code);

-- ─── lkp_category: dedup by code, keep lowest id ─────────────────────────────
DELETE t1 FROM lkp_category t1
  INNER JOIN lkp_category t2
  ON t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_category_code
  ON lkp_category (code);

-- ─── lkp_status: dedup by (entity_type, code), keep lowest id ────────────────
DELETE t1 FROM lkp_status t1
  INNER JOIN lkp_status t2
  ON t1.entity_type = t2.entity_type AND t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_status_entity_code
  ON lkp_status (entity_type, code);

-- ─── lkp_rca_method: dedup by code ───────────────────────────────────────────
DELETE t1 FROM lkp_rca_method t1
  INNER JOIN lkp_rca_method t2
  ON t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_rca_method_code
  ON lkp_rca_method (code);

-- ─── lkp_rca_category: dedup by code ─────────────────────────────────────────
DELETE t1 FROM lkp_rca_category t1
  INNER JOIN lkp_rca_category t2
  ON t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_rca_category_code
  ON lkp_rca_category (code);

-- ─── lkp_benefit_type: dedup by code ─────────────────────────────────────────
DELETE t1 FROM lkp_benefit_type t1
  INNER JOIN lkp_benefit_type t2
  ON t1.code = t2.code AND t1.id > t2.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lkp_benefit_type_code
  ON lkp_benefit_type (code);
