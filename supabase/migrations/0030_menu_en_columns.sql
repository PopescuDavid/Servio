-- 0030_menu_en_columns.sql
--
-- Adds optional English translations to menu content so foreign diners
-- can read the menu in EN when they tap the language toggle. Romanian
-- stays the canonical / source-of-truth column on every row; the _en
-- columns are nullable overrides. When NULL, the diner-side loader
-- falls back to the RO value, so empty translations never break the
-- page.
--
-- Why nullable text (not NOT NULL with empty-string default):
--   NULL is the unambiguous "not translated yet" signal. The server
--   action that saves the form will normalise empty / whitespace-only
--   input back to NULL so the fallback path triggers cleanly.
--
-- Scope decisions for v1 (see project_specs.md):
--   * `items.tag` skipped — short, often universal, owner can pick
--     wording that works in both languages.
--   * `option_groups` / `option_choices` skipped — no dashboard editor
--     exists for these today; we'll add columns + UI together when the
--     option editor lands. Option labels render in RO regardless of
--     diner locale for now.
--
-- RLS: no new policies needed. The existing row-level policies on
-- `categories` and `items` already cover the new columns:
--   * Public diner reads go through the same SELECT path.
--   * Dashboard writes go through owner/manager-gated server actions
--     that already authenticate on the parent row.

alter table public.categories
  add column if not exists name_en text,
  add column if not exists tagline_en text;

alter table public.items
  add column if not exists name_en text,
  add column if not exists description_en text;
