-- Create model_display: marketing/UX knobs for the new code-defined model catalog.
--
-- The catalog (modelName / binding / template — 三层) lives in code post-Stage-0;
-- this table holds the small set of *admin-editable* per-row knobs that must stay
-- in the DB (recommended flag, display order, badge text, optional description/icon
-- overrides). Everything else (capabilities, costs, base URL...) is code-defined.
--
-- `code` is the catalog identifier (modelName for scope='model', binding code for
-- scope='binding'). No FK to platform_model_templates because:
--   - scope='model' rows reference the catalog modelName layer, which is code-only
--   - scope='binding' rows reference the catalog binding code, also code-only
-- The catalog itself is the source of truth; orphaned rows here are inert.
--
-- Partial indexes keep the hot paths cheap: the dashboard normally only reads rows
-- where is_recommended is true OR display_order has been bumped above zero.

CREATE TABLE IF NOT EXISTS model_display (
  code              text PRIMARY KEY,
  scope             text NOT NULL CHECK (scope IN ('model','binding')),
  is_recommended    boolean NOT NULL DEFAULT false,
  display_order     integer NOT NULL DEFAULT 0,
  badge_text        text,
  description_override text,
  icon_override     text,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  updated_by        text
);

CREATE INDEX IF NOT EXISTS idx_model_display_recommended ON model_display(is_recommended) WHERE is_recommended;
CREATE INDEX IF NOT EXISTS idx_model_display_order ON model_display(display_order DESC) WHERE display_order > 0;
