# project_specs.md

> Living spec. Update before each feature per CLAUDE.md.

---

## Completed: App skeleton + design system
*See git history. Diner menu at `/r/maison/table/T1` is mocked, dashboard + kitchen are stubs.*

---

## Current task: Supabase foundation — schema + RLS + clients (Romania v1)

### Goal
Stand up the multi-tenant Supabase database **complete, correct, and security-hardened on the first migration**, plus the Next.js client wiring needed to query it. After this task the schema is final for v1 — every table, FK, index, enum, RLS policy, helper function, public view, and audit hook the rest of the app will need is in place. No application UI changes yet (mock menu still renders); next specs will swap reads/writes onto this foundation feature-by-feature.

### Locale defaults (Romania)
- **Currency:** `ron` (Romanian Leu). All money stored as `_bani` integers (1 RON = 100 bani). Display formatting `lei`.
- **Locale:** `ro-RO`.
- **Timezone:** `Europe/Bucharest`.
- **Country code:** `RO`.
- **VAT default:** `tax_rate_bps = 900` (9% — reduced VAT for restaurant/HORECA in Romania). Configurable per restaurant.
- **Session expiry default:** **15 minutes, fixed window (no sliding extension).** Range: 10–120 min, configurable per restaurant.
- **Session mode default:** **`staff_open_required`** — secure-by-default. Restaurants opt into `auto_open_on_scan` for frictionless flow.

### Session security model — chosen design and why
**Decision: short fixed expiry + transparent frontend re-open.**

Why fixed beats sliding:
- A sliding window can be kept alive indefinitely by an attacker who has the cookie — they just keep making requests.
- A fixed window guarantees the cookie is dead after N minutes regardless of activity.

Why the diner doesn't notice:
- In `auto_open_on_scan` mode, opening a session is unauthenticated — visiting the URL is enough. The frontend silently calls the open-session endpoint when the cookie expires. The diner sees no interruption, no re-scan, no banner.
- In `staff_open_required` mode, expiry IS visible: the diner sees "Ask staff to extend your table". That's the deliberate cost of the secure mode.

What short expiry actually defends against:
- ✓ Passive cookie theft (phone left on table, screen-share leak, browser cache theft) → window capped at 15 min.
- ✓ Stale sessions after a diner leaves → next diner gets a clean session.
- ✗ Active bot replay — the URL is public; a bot can re-open a session itself. Not solved by expiry alone.

So short expiry is **one layer**, paired with:
- **One active session per table** — partial unique index on `(table_id) WHERE status='active'`. Opening a new session auto-`expires` the previous one in the same transaction.
- **SHA-256 hashed tokens** at rest — DB leak doesn't replay.
- **Cookie path-scoped per-table** — `Path=/r/<slug>/table/<code>`; a copied cookie doesn't grant access to other tables.
- **UA + IP fingerprint** captured at session open; mismatches logged to `audit_events` (don't block — flaky networks change IPs).
- **Per-session rate limit** at the order-placement action (lands with the order spec): max 10 orders / 5 min / session.

Why default to `staff_open_required`:
- `auto_open_on_scan` lets anyone passing by open a session for any table. The session itself is harmless (no orders without the cookie back at the diner's device), but it pollutes audit logs and could be used as a DoS / spam vector.
- `staff_open_required` makes the staff dashboard the auth boundary: a session only exists if a real human said "diners just sat down at T3". That matches how Romanian restaurant flow already works (waiter greets, takes drinks order).
- Restaurants that want lower friction can opt in.

### Why one big migration
The user asked for "fully correctly initialized from the first time". A complete, reviewed initial migration:
- avoids RLS / FK ordering surprises later
- gives every future feature spec a stable target
- lets us seed Maison once and keep using `/r/maison/table/T1` end-to-end through the rest of development

### User role(s) affected
- **Anon** (diner) — public menu read once `restaurants.is_published = true`; no order writes via RLS. Order placement is mediated by a service-role server action that validates the table-session cookie.
- **`owner`** — full control inside their `restaurant_id`.
- **`manager`** — menu / tables / sessions / orders.
- **`waiter`** — sessions + mark orders served.
- **`kitchen`** — read/update kitchen-station order items.
- **`bar`** — read/update bar-station order items.
- Cross-tenant access blocked at the RLS layer for every table that has `restaurant_id`.

### Pages / routes
None changed this task. Mock menu still renders. The next spec ("Replace mock with real menu") will swap the diner page onto Supabase.

### Data model — full schema

#### Enums
| name | values |
|---|---|
| `member_role` | `owner`, `manager`, `waiter`, `kitchen`, `bar` |
| `session_status` | `active`, `closed`, `expired`, `abandoned` |
| `session_mode` | `auto_open_on_scan`, `staff_open_required` |
| `tile_theme` | `light`, `parchment`, `dark` |
| `station` | `kitchen`, `bar` |
| `order_status` | `pending_payment`, `paid`, `preparing`, `ready`, `served`, `cancelled`, `refunded` |
| `order_item_status` | `pending`, `preparing`, `ready`, `served`, `cancelled` |
| `option_kind` | `single`, `multi` |

#### Tables
> All money columns are named `_bani` (Romanian subunit, 1 RON = 100 bani) and typed `integer`. No floats anywhere.

| table | purpose | key columns |
|---|---|---|
| `restaurants` | tenant root | `id`, `slug citext` (unique, `^[a-z0-9-]{2,40}$`), `name`, `brand_mark`, `currency` (default `'ron'`), `locale` (default `'ro-RO'`), `timezone` (default `'Europe/Bucharest'`), `country_code` (default `'RO'`), `tax_rate_bps` (default 900 = 9% VAT), `tax_id` (CUI/CIF, nullable), `address`, `city`, `support_email citext`, `support_phone`, `business_hours jsonb` (shape `{mon:[{open:"10:00",close:"22:00"}], …}`), `session_mode` (default `staff_open_required`), `session_default_minutes` (default 15, CHECK 10–120), `min_order_bani` (default 0), `service_charge_bps` (default 0), `accepts_card bool` (default true), `accepts_cash bool` (default true), `is_published bool` (default false), `is_accepting_orders bool` (default true) — owner kill-switch, `theme_overrides jsonb`, `created_at`, `updated_at` |
| `restaurant_members` | user ↔ restaurant ↔ role | `id`, `restaurant_id`, `user_id` (FK `auth.users` ON DELETE SET NULL), `role` (`member_role`), `created_by uuid`, unique (`restaurant_id`,`user_id`), `created_at`, `updated_at` |
| `categories` | menu sections | `id`, `restaurant_id`, `name`, `tagline`, `theme` (`tile_theme`), `hero_img_colors text[2]`, `image_url`, `position int`, `is_active bool`, timestamps |
| `items` | dishes / drinks | `id`, `restaurant_id`, `category_id`, `name`, `description`, `price_bani int CHECK >= 0`, `tag`, `image_url`, `img_colors text[2]`, `station` (`station`), `is_available bool`, `position int`, `allergens text[]`, timestamps |
| `item_options` | option group on an item (Size, Extras…) | `id`, `item_id`, `restaurant_id` (denormalized for RLS), `name`, `kind` (`option_kind`), `is_required bool`, `position int` |
| `item_option_choices` | individual option choice | `id`, `item_option_id`, `restaurant_id` (denormalized for RLS), `label`, `price_delta_bani int`, `position int`, `is_default bool` |
| `tables` | physical tables | `id`, `restaurant_id`, `code citext` (unique within restaurant, e.g. `T1`), `label`, `seats int CHECK > 0`, `is_active bool`, `qr_revision int default 1` (bump to invalidate printed QR codes if needed), timestamps |
| `table_sessions` | active diner session at a table | `id`, `restaurant_id`, `table_id`, **`token_hash bytea` (unique, sha256 of opaque 32-byte token; raw token never stored)**, `status` (`session_status`), `mode` (`session_mode` snapshot from restaurant at open time), `opened_by uuid` (`auth.users.id` nullable; required if `staff_open_required`), `opened_at`, `expires_at` (sliding), `last_activity_at`, `closed_at`, `closed_by uuid`, `client_user_agent text`, `client_ip inet`, timestamps |
| `orders` | placed order | `id`, `restaurant_id`, `table_session_id`, `status` (`order_status`), `subtotal_bani`, `service_charge_bani`, `tax_bani`, `total_bani`, `currency`, `stripe_payment_intent_id`, `stripe_refund_id`, `fiscal_receipt_id text` (nullable — reserved for ANAF/POS integration), `paid_at`, `served_at`, `cancelled_at`, `notes`, `placed_by uuid` (nullable — null for diner-placed, staff `auth.users.id` for waiter-placed), timestamps |
| `order_items` | line item with snapshotted name/price/options | `id`, `order_id`, `restaurant_id` (denormalized for RLS / KDS), `item_id` (FK ON DELETE SET NULL — keep history if item deleted), `name_snapshot`, `unit_price_bani_snapshot`, `quantity int default 1 CHECK > 0`, `options_snapshot jsonb` (shape `[{group_name,choice_label,price_delta_bani},…]`), `line_total_bani CHECK >= 0`, `station` (snapshot), `status` (`order_item_status`), `prepared_at`, `served_at`, timestamps |
| `audit_events` | append-only audit trail for sensitive ops | `id`, `restaurant_id`, `actor_user_id` (nullable for system events), `event_type text` (`member.added`, `member.role_changed`, `member.removed`, `restaurant.published`, `restaurant.kill_switch_toggled`, `session.staff_opened`, `session.staff_closed`, `order.refunded`), `target_table text`, `target_id uuid`, `payload jsonb`, `client_ip inet`, `client_user_agent text`, `created_at` |

#### Constraints / invariants
- All `id` columns: `uuid` default `gen_random_uuid()`, primary key.
- All FKs `on delete cascade` from parent (e.g. deleting a restaurant cascades) **except** `auth.users` references which are `on delete set null` (we don't want a user deletion to wipe restaurant data).
- `restaurants.slug` matches `^[a-z0-9-]{2,40}$` (CHECK), `citext` so case-insensitive uniqueness.
- `restaurants.currency in ('ron','eur','usd')` (CHECK — extensible later).
- `restaurants.country_code` ISO-3166-1 alpha-2 (CHECK length=2).
- `restaurants.tax_rate_bps between 0 and 10000`.
- `restaurants.session_default_minutes between 10 and 120`.
- `restaurants.service_charge_bps between 0 and 2500` (max 25%).
- `restaurants.accepts_card OR restaurants.accepts_cash` must be true (CHECK — at least one payment method).
- `tables.code` unique per restaurant (composite unique index, citext).
- `items.price_bani >= 0`. `items.allergens` constrained to known set via CHECK or trigger (gluten, dairy, eggs, nuts, peanuts, soy, fish, shellfish, sesame, mustard, celery, sulphites, lupin, molluscs).
- `table_sessions`: only one row per `table_id` with `status = 'active'` (partial unique index).
- `orders.total_bani = subtotal_bani + service_charge_bani + tax_bani` (CHECK).
- `orders.currency = restaurants.currency` enforced via trigger on insert.
- `order_items.line_total_bani >= 0` (CHECK).
- `order_items.restaurant_id` must equal `orders.restaurant_id` (CHECK via trigger or FK composite).
- `restaurant_members`: a restaurant must have at least one `owner` at all times (trigger on UPDATE/DELETE).

#### Indexes
- `restaurants(slug)` unique.
- `restaurant_members(user_id)` — for "what restaurants does this user belong to" lookup.
- `categories(restaurant_id, position)`.
- `items(restaurant_id, category_id, position)`.
- `items(restaurant_id, is_available)`.
- `item_options(item_id, position)`.
- `item_option_choices(item_option_id, position)`.
- `tables(restaurant_id, code)` unique.
- `table_sessions(token)` unique.
- `table_sessions(table_id) WHERE status='active'` unique partial.
- `table_sessions(restaurant_id, status, expires_at)` — for the expiry sweeper.
- `orders(restaurant_id, status, created_at desc)`.
- `orders(table_session_id)`.
- `order_items(order_id)`.
- `order_items(restaurant_id, station, status, created_at)` — KDS query path.

### Helper functions
All in a private `app` schema (NOT exposed via PostgREST). All `SECURITY DEFINER` functions explicitly set `search_path = app, pg_catalog` to prevent search-path injection.

| function | purpose | security |
|---|---|---|
| `app.set_updated_at()` | trigger — bumps `updated_at` on every row update | invoker, volatile |
| `app.is_member_of(p_restaurant_id uuid) returns boolean` | does `auth.uid()` exist in `restaurant_members` for this restaurant? | DEFINER, EXECUTE granted to `authenticated` only |
| `app.member_role(p_restaurant_id uuid) returns member_role` | role for `auth.uid()` in this restaurant, NULL if none | DEFINER, `authenticated` only |
| `app.has_any_role(p_restaurant_id uuid, p_roles member_role[]) returns boolean` | role-gate check | DEFINER, `authenticated` only |
| `app.hash_token(raw bytea) returns bytea` | `digest(raw, 'sha256')` — used by server actions to hash session tokens before lookup | invoker, immutable |
| `app.expire_old_sessions() returns int` | bulk-update sessions where `expires_at < now()` and `status='active'` to `expired`. Called by `pg_cron` every minute. | DEFINER, EXECUTE granted to `service_role` only |
| `app.guard_last_owner()` | trigger — block UPDATE/DELETE that would leave a restaurant without any `owner` | DEFINER |
| `app.guard_currency_match()` | trigger — `orders.currency` must equal `restaurants.currency` on insert | invoker |
| `app.guard_order_item_tenant()` | trigger — `order_items.restaurant_id` must match `orders.restaurant_id` | invoker |
| `app.audit(event_type text, restaurant_id uuid, target_table text, target_id uuid, payload jsonb)` | append a row to `audit_events`; called from server actions | DEFINER, `authenticated` + `service_role` |

`updated_at` triggers attached to: `restaurants`, `restaurant_members`, `categories`, `items`, `item_options`, `item_option_choices`, `tables`, `table_sessions`, `orders`, `order_items`.

### RLS policies (every table has RLS enabled)

#### Default-deny everywhere
- `ALTER TABLE … ENABLE ROW LEVEL SECURITY` on every app table — including `audit_events`.
- `REVOKE ALL ON SCHEMA public FROM PUBLIC` and `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC` to remove default Postgres grants.
- Anon role gets **no direct table access**. Anon reads are routed through a small set of `public_*` views (see below).

#### Public anon read — via views, not tables
Anon's only schema surface is four views. Underlying tables are NOT granted to anon.

| view | columns | filter |
|---|---|---|
| `public_restaurants` | `id, slug, name, brand_mark, currency, locale, timezone, theme_overrides, session_mode, is_accepting_orders, business_hours, support_email, support_phone, address, city` | `is_published = true` |
| `public_categories` | `id, restaurant_id, name, tagline, theme, hero_img_colors, image_url, position` | parent restaurant `is_published` AND `is_active` |
| `public_items` | `id, restaurant_id, category_id, name, description, price_bani, tag, image_url, img_colors, position, allergens` | parent restaurant `is_published` AND `is_available` |
| `public_item_options` | `id, item_id, name, kind, is_required, position` + nested choices via separate view | parent restaurant `is_published` AND parent item `is_available` |
| `public_item_option_choices` | `id, item_option_id, label, price_delta_bani, position, is_default` | parent published+available |

Views are `SECURITY INVOKER` and use `WITH (security_invoker = true)` so they respect underlying RLS. But because anon has no direct grants on the base tables, we additionally grant SELECT on these views to `anon` and rely on the WHERE filter.

To prevent enumeration of unpublished restaurants:
- The view filter excludes them.
- `restaurants` itself is not granted to anon (so even direct REST calls 401).

#### Authenticated dashboard reads/writes
For each tenant-owned table (`categories`, `items`, `item_options`, `item_option_choices`, `tables`, `table_sessions`, `orders`, `order_items`):
- SELECT — `app.is_member_of(restaurant_id)`.
- INSERT/UPDATE/DELETE — `app.has_any_role(restaurant_id, allowed)` where `allowed` is per-table:
  - menu tables (`categories`, `items`, `item_options`, `item_option_choices`): `owner`, `manager`.
  - `tables`: `owner`, `manager`.
  - `table_sessions`: insert/update by `owner`, `manager`, `waiter`. Diner inserts go through service-role server action.
  - `orders`: insert by `owner`, `manager`, `waiter`. Update status by `owner`, `manager`, `waiter`, plus `kitchen`/`bar` constrained to status transitions on items at their station (enforced in the server action, not in pure RLS).
  - `order_items`: update (`status`, `prepared_at`, `served_at`) allowed for `owner`, `manager`, `waiter`, plus `kitchen` if `station='kitchen'`, `bar` if `station='bar'`.

`restaurants` table:
- SELECT — `is_published = true` OR `app.is_member_of(id)`.
- UPDATE — `app.has_any_role(id, ['owner','manager'])`.
- INSERT/DELETE — service-role only (creating a new restaurant tenant is provisioning).

`restaurant_members` table:
- SELECT — `app.is_member_of(restaurant_id)`.
- INSERT/UPDATE/DELETE — `app.has_any_role(restaurant_id, ['owner'])`. Owner cannot demote / remove themselves if they are the last owner (enforced by trigger).

#### Diner order writes (service role)
Diner has no `auth.uid()`. The Next.js server action:
1. Reads the HTTP-only cookie `srm_session` (raw 32-byte token, base64url).
2. Computes `sha256(token)` and looks up `table_sessions WHERE token_hash = $1 AND status='active' AND expires_at > now()` via the unique index.
3. Re-validates the session's `restaurant_id` and `table_id` match the URL (`slug`/`code`) — defends against cookie reuse on a different table.
4. Re-validates every `item_id` is `is_available=true` and belongs to the same `restaurant_id`.
5. Re-computes prices server-side from the DB (browser cart data is never trusted for pricing or item identity).
6. Inserts the order using the **service role** client — bypassing RLS but enforcing tenancy via app code.
7. Updates `table_sessions.last_activity_at = now()` (for telemetry/audit only — `expires_at` is **never** extended).

If the lookup fails (expired/closed/missing): server clears the cookie and either (a) opens a fresh session in `auto_open_on_scan` mode, or (b) returns 401 with "Ask staff" in `staff_open_required` mode. The diner UI handles (a) transparently and surfaces (b) as a clear banner.

The token's raw bytes are never persisted; `token_hash` is what's stored. The cookie is set with `Path=/r/<slug>/table/<code>` so it isn't sent to other tables' URLs.

### API / server actions
None this task. Just the wiring:
- `lib/supabase/server.ts` — server-component / server-action client (uses cookies, anon key).
- `lib/supabase/browser.ts` — client component client (anon key).
- `lib/supabase/admin.ts` — service-role client. **Server-only.** Throws if imported from a client component.
- `lib/supabase/middleware.ts` — Next middleware that refreshes auth cookies on each request.
- `lib/database.types.ts` — typed schema generated by `supabase gen types typescript`.
- `middleware.ts` (project root) — calls the Supabase middleware on `/dashboard/*`.

### Stripe / payment impact
Schema columns reserved on `orders`: `stripe_payment_intent_id`, `stripe_refund_id`, `paid_at`. No Stripe code yet.

### Security rules — explicit checklist
**Schema / DB**
- All RLS policies default-deny (RLS enabled, no matching policy = no access).
- `REVOKE ALL ON SCHEMA public FROM PUBLIC` + `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC` so anon doesn't inherit accidental grants.
- Anon never queries base tables — only the four `public_*` views, and only their explicit columns.
- Helper functions live in `app` schema, not `public`. The `app` schema is **not exposed via PostgREST** (`db_schemas` setting only includes `public`, `graphql_public`).
- All `SECURITY DEFINER` functions explicitly `SET search_path = app, pg_catalog` to block search-path hijack.
- No `SECURITY DEFINER` function is callable by anon.
- `app.expire_old_sessions` EXECUTE granted only to `service_role` (called by `pg_cron`).
- `audit_events` is append-only — UPDATE/DELETE policies deny everyone except service-role.
- Session tokens stored as `bytea` SHA-256 hash, never raw. Even a full DB dump can't replay sessions.
- Prepared-statement / parameter binding everywhere; the codebase never builds SQL strings.

**App**
- Service-role key is **only** read in `lib/supabase/admin.ts`. That file starts with `import 'server-only'` so any accidental client-component import becomes a Next build error.
- `.env.local` is gitignored; `SUPABASE_SERVICE_ROLE_KEY` lives only there and in Vercel server-side env.
- Diner cookie `srm_session` is HTTP-only, `Secure` in production, `SameSite=Lax`, path-scoped to `/r`, max-age = `session_default_minutes * 60`.
- Server actions re-validate everything: item availability, prices, restaurant_id of every cart line, session activity. Browser cart data is never trusted for money.
- `restaurant_id` is a parameter on every privileged server action; it is checked against `app.is_member_of()` before any write — never inferred from the request body alone.
- Rate limiting: scaffolded as a TODO (lands in the order-placement spec) — Vercel Edge Middleware + Upstash, e.g. 10 orders / minute / `table_session_id`, 30 menu reads / sec / IP.

**Romanian regulatory bits to keep in mind (out of scope for this spec, but the schema supports them)**
- VAT-registered businesses must issue fiscal receipts. `orders.id` will pair with a fiscal receipt id from a future POS/ANAF integration; column reserved as `orders.fiscal_receipt_id` — **add now** to avoid a migration later.
- ANAF e-Factura (B2B) eventually needs `tax_id` (CUI) on the restaurant — already added.

### Edge cases
- New restaurant created with no menu → diner page shows empty state (handled in next spec).
- Diner scans QR for a table that has no active session and `session_mode = staff_open_required` → server returns "Ask staff to open your table" placeholder.
- Diner scans QR for an expired session → middleware deletes the cookie, server starts a fresh session per `session_mode`.
- Two diners on one table → they share the same `table_session_id` (cookie-shared by URL); orders are pooled to the table session, not to a specific diner.
- Owner removes themselves → trigger blocks if they are the last owner.
- Item is set unavailable mid-order → diner sees stale UI until refresh; order placement re-validates and rejects unavailable items.
- `is_accepting_orders = false` (kill-switch) → diner page renders read-only menu with "Currently not accepting orders" banner; order server action returns 409.
- Restaurant unpublished while diners are mid-order → existing active sessions can still place orders (their cookie is valid); new diners hit a 404. We don't yank in-flight diners.
- Cookie tampering → `token_hash` lookup fails → 401, cookie cleared.
- Restaurant changes currency mid-life → blocked by trigger if any non-cancelled orders exist (fail-loud rather than silently mismatch).
- Session expires mid-meal in `auto_open_on_scan` mode → frontend silently opens a new session, retries the action; diner sees no banner.
- Session expires mid-meal in `staff_open_required` mode → diner sees "Ask staff to extend your table" banner, dashboard "Active tables" view shows the expired one with a one-click "Reopen" button.
- Restaurant config flips `accepts_card`/`accepts_cash` mid-order → checkout server action re-validates against current config; rejects with a clear error if the diner's chosen method is no longer accepted.
- Restaurant flips `session_mode` from `auto_open_on_scan` to `staff_open_required` while sessions are active → existing sessions remain valid until their fixed expiry; new scans require staff.

### Done criteria
- `supabase init` directory committed.
- `supabase/migrations/0001_init.sql` created — schema, types, tables, indexes, constraints, triggers.
- `supabase/migrations/0002_rls.sql` created — `app` schema, helper functions, public views, RLS enable + policies, REVOKEs, GRANTs.
- `supabase/seed.sql` created — inserts Maison (Bucharest address, RON currency, 9% VAT, **15-min fixed sessions, `staff_open_required`**, `accepts_card=true`, `accepts_cash=true`, `is_published=true`), 3 categories, 9 items, 2 option groups (Size, Extras), 6 tables (`T1`–`T6`). Seed does NOT create `auth.users` rows — owner accounts are created by the user signing up through the auth UI in a later spec.
- `supabase db push` against the user's project succeeds with no errors.
- `supabase db execute --linked --file supabase/seed.sql` loads Maison.
- `npx supabase gen types typescript --linked > lib/database.types.ts` succeeds.
- `lib/supabase/{server,browser,admin,middleware}.ts` + root `middleware.ts` written, typed, with `import 'server-only'` on `admin.ts`.
- `npm run build` and `npm run typecheck` both pass.
- App still runs unchanged (`/r/maison/table/T1` still uses the mock — replacement is the next spec).

### File plan
```
supabase/
  config.toml                    ← supabase init
  migrations/
    0001_init.sql                ← schema, indexes, triggers, constraints
    0002_rls.sql                 ← app schema, helpers, RLS policies
  seed.sql                       ← Maison + items + options + tables
lib/
  supabase/
    server.ts                    ← createClient() with Next cookies
    browser.ts                   ← createClient() for client components
    admin.ts                     ← service-role client (server-only)
    middleware.ts                ← updateSession() helper for Next middleware
  database.types.ts              ← generated types
middleware.ts                    ← Next middleware entry
.env.local.example               ← already exists; add SUPABASE_PROJECT_REF
```

### Out of scope (next specs, in this order)
1. **Auth UI** — sign in / sign out for staff; `/dashboard/*` middleware redirect to `/sign-in`.
2. **Replace mock menu with real query** — diner page fetches from Supabase, deletes `lib/mock-menu.ts`.
3. **Table session lifecycle** — QR scan opens session, sets cookie, server-side validation on order placement; expiry sweeper cron.
4. **Order placement + Stripe** — checkout server action, payment intent, webhook → `paid`.
5. **KDS realtime** — `/dashboard/kitchen` subscribes to `order_items` changes filtered by station.
6. **Dashboard CRUD** — menu / tables / sessions / orders management screens.

---

## Step-by-step runbook (you ↔ me)

This is what we'll do in order. **Do not run anything until I tell you the spec is approved and the files are written.**

| # | Who | Step | Output |
|---|---|---|---|
| 1 | **You** | Approve this spec or note changes. | "approved" |
| 2 | Me | Write all files in the file plan. | committed locally |
| 3 | **You** | Create the Supabase project at supabase.com (free tier). Note the **Project Ref** (e.g. `abcd1234efgh`) from the URL or Settings → General. | project ref |
| 4 | **You** | In Project Settings → API, copy the three values into `.env.local` (use `.env.local.example` as template): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. | `.env.local` |
| 5 | **You** | Install the Supabase CLI: `npm install -g supabase`. Verify with `supabase --version`. | CLI installed |
| 6 | **You** | `supabase login` (opens browser, paste token). | logged in |
| 7 | **You** | From the project root: `supabase link --project-ref <your-ref>`. Enter DB password when prompted. | linked |
| 8 | **You** | `supabase db push` — pushes both migrations. | schema applied |
| 9 | **You** | `npx supabase db reset --linked --no-seed` is **NOT** what we run on a real project (it drops data). For seeding the linked project we'll run `supabase db execute --linked --file supabase/seed.sql` instead. | seed loaded |
| 10 | **You** | `npx supabase gen types typescript --linked > lib/database.types.ts` | types generated |
| 11 | **You** | `npm run build` to verify types compile. Send me the output. | green build |
| 12 | Me | If anything failed at step 8/9/10/11, diagnose and ship a follow-up migration. | fixes |

I'll write the migrations so they're idempotent where it matters and ordered correctly so step 8 succeeds top-to-bottom.

---

## Completed: Supabase foundation
Migrations applied to project `ibosibrmeajquqtnpxcb`. Maison seeded (3 categories, 9 items, 6 tables, 2 option groups, 4 choices). `lib/database.types.ts` regenerated. `npm run build` green. `lib/mock-menu.ts` still in use by the diner page — replaced in spec #2.

---

## Current task: Auth UI + dashboard shell

### Goal
Stand up email/password authentication so restaurant staff can sign in to the dashboard, and so future specs can rely on `auth.uid()` being a real user. Add a minimal dashboard shell with **current user / restaurant / role / sign-out**, and a guard that bounces unauthenticated visitors away from `/dashboard/*`. After this task: you (or any owner) can sign up, get bound to Maison as `owner` via a one-time bootstrap step, sign in, see your role, and sign out. No menu/order CRUD yet — that's spec #6.

### Why this is first
Every later spec assumes a logged-in staff user. Without auth: no RLS coverage on dashboard reads, no `placed_by` on staff-created orders, no way to test the role-gated policies we already shipped, no way to manage anything in the browser. It also closes the loop on the security model — RLS denies cross-tenant access, and now we have the user identity that RLS keys off.

### User role(s) affected
- **Anon** — visits `/sign-in`, `/sign-up`, password-reset pages. Anon visiting `/dashboard/*` is redirected to `/sign-in?next=...`.
- **Authenticated, no membership** — signed in but not in `restaurant_members`. Lands on `/dashboard/no-access` with copy "Ask your owner to invite you." (Future invite flow handles this properly.)
- **Authenticated, single membership** — auto-selected on dashboard load.
- **Authenticated, multi-restaurant** — sees a restaurant switcher. Active selection persisted in a cookie `srm_active_restaurant`.
- All five member roles (`owner`, `manager`, `waiter`, `kitchen`, `bar`) are authenticated identically; what they can DO is gated by RLS + future per-page role checks.

### Pages / routes
| route | render | purpose |
|---|---|---|
| `/sign-in` | server component | email + password form; redirects to `next` param or `/dashboard` on success |
| `/sign-up` | server component | email + password + password confirm; on success says "check your email" |
| `/auth/callback` | route handler | exchanges Supabase email-confirmation `?code=` for a session cookie, then redirects |
| `/auth/forgot-password` | server component | enter email → Supabase sends reset link |
| `/auth/reset-password` | server component | new password form (reached via the email link) |
| `/sign-out` | route handler (POST only) | clears session, redirects to `/sign-in` |
| `/dashboard` | server component | auth-guarded; shows current user/restaurant/role; placeholder cards for upcoming sections |
| `/dashboard/no-access` | server component | shown when authenticated user has no `restaurant_members` row |
| `/dashboard/kitchen` | (already exists) | gets the same dashboard shell wrapping |

Dashboard layout (`app/dashboard/layout.tsx`) gets a top bar:
- Brand mark + restaurant name + role badge
- Restaurant switcher dropdown (only if user has 2+ memberships)
- User email
- Sign-out button (form POST → `/sign-out`)

### Data model changes
**None.** `restaurant_members` already exists from spec #1. `auth.users` is managed by Supabase Auth.

### API / server actions
| file | export | purpose |
|---|---|---|
| `app/sign-in/actions.ts` | `signIn(formData)` | Supabase `auth.signInWithPassword`; on success redirect to `next` or `/dashboard`; on error return `{ error }` |
| `app/sign-up/actions.ts` | `signUp(formData)` | Supabase `auth.signUp` with `emailRedirectTo` pointing at `/auth/callback`; on success render "check your email" state |
| `app/auth/forgot-password/actions.ts` | `requestPasswordReset(formData)` | `auth.resetPasswordForEmail` |
| `app/auth/reset-password/actions.ts` | `updatePassword(formData)` | `auth.updateUser({ password })` |
| `app/sign-out/route.ts` | `POST` | `auth.signOut`; redirects to `/sign-in` |
| `app/auth/callback/route.ts` | `GET` | `auth.exchangeCodeForSession(code)`; redirects to `/dashboard` |
| `lib/auth/current.ts` | `getCurrentUser()`, `getCurrentMembership()`, `getActiveRestaurant()` | server-only helpers used by the dashboard layout |

Form validation: native HTML5 `required` + `type=email` + `minLength=8` for passwords. Server actions re-validate (don't trust the browser).

### Supabase / RLS impact
- **No new policies.** `restaurant_members` already has `members_select_member` (read for any member of the restaurant). The dashboard reads "what restaurants does the current user belong to" via `select restaurant_id, role, restaurants(slug,name) from restaurant_members where user_id = auth.uid()` — RLS lets each user see their own membership row because they ARE a member of that restaurant.
- **Email templates** — Supabase dashboard → Auth → Email Templates. The "Confirm signup" template's redirect URL must point at `<site_url>/auth/callback`. The "Reset password" template's redirect URL points at `<site_url>/auth/reset-password`. Default Supabase templates already contain `{{ .ConfirmationURL }}` so this works as long as the site URL is configured in Auth settings.
- **Site URL + redirect allowlist** — Supabase dashboard → Auth → URL Configuration:
  - Site URL: `http://localhost:3000` (dev) or your Vercel URL (prod)
  - Additional Redirect URLs: include `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/reset-password`
- **One-time owner bootstrap** — after I sign up `cristipope23@gmail.com`, I run a one-line SQL in the Supabase SQL editor (provided in the runbook) to insert a `restaurant_members` row binding my user_id to Maison as `owner`. Future "invite staff" spec replaces this with an invitation flow.

### Stripe / payment impact
None.

### Security rules
- **Server-action only writes.** All auth mutations (sign in, sign up, sign out, reset) go through server actions / route handlers — never client-side `supabase.auth.*` from a form. This keeps the cookie-set semantics correct under SSR and avoids token leakage in client logs.
- **Middleware enforces auth on `/dashboard/*` and `/sign-out`.** Already wired to `lib/supabase/middleware.ts`; we'll extend it to do the redirect logic.
- **Logged-in users get bounced FROM `/sign-in` and `/sign-up`** to `/dashboard` (prevents stale session confusion).
- **`next` param is sanitized.** Only relative paths starting with `/` and not starting with `//` are honored — never an absolute URL (open-redirect prevention).
- **Sign-out is POST-only.** A GET `/sign-out` would let a CSRF image tag log users out. POST + form action only.
- **No "remember me" toggle.** Supabase JWT expiry is set in `supabase/config.toml` (1 hour); refresh tokens rotate; that's the policy.
- **Password minimum 8 chars** enforced both client-side (HTML attr) and server-side (server action validates).
- **Rate limiting** — Supabase has built-in auth rate limits (sign-in: 30/hr/IP, password reset: 5/hr/email). We don't add app-level limiting in this spec.
- **Error messages are generic.** "Invalid email or password" — never disclose which one was wrong (account-enumeration defense).
- **Supabase `enable_anonymous_sign_ins = false`** — already set in `supabase/config.toml`. Confirms anon JWTs cannot be issued by mistake.

### Edge cases
- User signs up with an email already in the system → Supabase returns a generic "check your email" response (per Supabase's anti-enumeration default); UI mirrors that messaging.
- User clicks an expired email confirmation link → callback fails, shows "Link expired — request a new one" with a link to `/sign-up`.
- User confirms email but has no `restaurant_members` row → lands on `/dashboard/no-access`, not a 403.
- User in two restaurants switches via dropdown → cookie updates, page revalidates with the new restaurant context.
- User's only `restaurant_members` row is deleted while signed in → on next request they hit `/dashboard/no-access`.
- User changes password while in another tab → next mutation fails with "session expired"; middleware refresh catches it on the following request.
- Browser blocks third-party cookies for the Supabase domain → auth cookies are first-party (set on our app domain), so this isn't a problem.
- User signs out in tab A while tab B is open → tab B's next request hits middleware, which refreshes the (now-revoked) session and gets a 401 → middleware redirects to `/sign-in`.
- `/sign-in?next=/some/external/url` → sanitizer strips it; defaults to `/dashboard`.
- Supabase project is paused / DB unreachable → server actions return a friendly "Service temporarily unavailable" error rather than a 500 stacktrace.
- User on `/dashboard` while their Supabase email/password gets rotated by an admin → next refresh fails → bounce to `/sign-in`.

### Done criteria
- All routes above implemented with the design system's look (`@/.design-pkg`/Tailwind tokens already in `globals.css`).
- Middleware:
  - Anon visiting `/dashboard/*` → 302 to `/sign-in?next=<original>`.
  - Authenticated visiting `/sign-in`, `/sign-up`, `/auth/forgot-password` → 302 to `/dashboard`.
- Dashboard layout shows: restaurant name, role badge, user email, sign-out button. Restaurant switcher only if 2+ memberships.
- `/dashboard/no-access` renders for authenticated users without a `restaurant_members` row.
- Sign up → confirmation email → click link → land on `/dashboard/no-access`.
- After bootstrap SQL: refresh `/dashboard` → see Maison + role badge "owner".
- Sign out → bounced to `/sign-in`.
- Forgot password → email → reset → sign in with new password.
- `npm run typecheck` and `npm run build` green.
- Diner page (`/r/maison/table/T1`) still renders the mock menu (untouched in this spec).

### File plan
```
app/
  sign-in/
    page.tsx           ← form
    actions.ts         ← server action signIn()
  sign-up/
    page.tsx           ← form + success state
    actions.ts         ← server action signUp()
  auth/
    callback/route.ts  ← GET — exchange code for session
    forgot-password/
      page.tsx
      actions.ts       ← requestPasswordReset()
    reset-password/
      page.tsx
      actions.ts       ← updatePassword()
  sign-out/
    route.ts           ← POST — sign out + redirect
  dashboard/
    layout.tsx         ← UPDATED — add top bar, role badge, sign-out
    page.tsx           ← UPDATED — show member dashboard
    no-access/
      page.tsx         ← "ask your owner to invite you"
    switch-restaurant/
      route.ts         ← POST — set srm_active_restaurant cookie + redirect
components/
  auth/
    AuthCard.tsx       ← shared shell for sign-in/up/reset cards
    SubmitButton.tsx   ← form button with pending state via useFormStatus
  dashboard/
    DashboardTopBar.tsx
    RestaurantSwitcher.tsx
    SignOutButton.tsx
lib/
  auth/
    current.ts         ← getCurrentUser, getCurrentMembership, getActiveRestaurant
  supabase/
    middleware.ts      ← UPDATED — add the dashboard redirect logic
middleware.ts          ← matcher already covers /dashboard, /sign-in, /sign-up, /auth/*; add /sign-out
```

### Out of scope (next specs, in this order)
1. **Replace mock menu with real query** — diner page fetches from `public_*` views, deletes `lib/mock-menu.ts`.
2. **Table session lifecycle** — QR scan opens session, sets cookie, server-side validation; expiry sweeper already running via `pg_cron`.
3. **Order placement + Stripe** — checkout server action, payment intent, webhook → `paid`.
4. **KDS realtime** — `/dashboard/kitchen` subscribes to `order_items` filtered by station.
5. **Dashboard CRUD** — menu / tables / sessions / orders management screens.
6. **Invite staff flow** — owner invites by email → invitee confirms → `restaurant_members` row created (replaces the manual SQL bootstrap).

---

## Step-by-step runbook (you ↔ me) — Auth UI

| # | Who | Step | Output |
|---|---|---|---|
| 1 | **You** | Approve this spec or note changes. | "approved" |
| 2 | Me | Write all files in the file plan; verify `npm run build`. | green build |
| 3 | **You** | Supabase dashboard → **Auth → URL Configuration**: set Site URL to `http://localhost:3000`. Add `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/reset-password` under "Redirect URLs". | URLs configured |
| 4 | **You** | `npm run dev` → open `http://localhost:3000/sign-up` → sign up with `cristipope23@gmail.com`. Check your inbox, click the confirmation link. | account created |
| 5 | **You** | Open Supabase SQL editor and run the one-line bootstrap I'll provide (binds your user_id to Maison as `owner`). | owner bootstrapped |
| 6 | **You** | Refresh `/dashboard` → you should see "Maison · owner · cristipope23@gmail.com" and a sign-out button. | dashboard works |
| 7 | **You** | Try signing out, signing back in, the forgot-password flow. Send me the result. | end-to-end verified |

---

## Awaiting approval
Reply **"approved"** (or tell me what to change — auth method, route names, scope, layout) and I'll build it. The bootstrap SQL I'll hand you in step 5 is one line; you don't need to author it.

---

## Completed: Auth UI + dashboard shell
*Sign-in, sign-up, password reset, callback, sign-out, dashboard top bar with role badge / restaurant switcher, `/dashboard/no-access`, middleware redirect logic. See git diff and on-disk files.*

---

## Current task: Replace mock diner menu with real Supabase reads

### Goal
Make `/r/[slug]/table/[tableCode]` render the real, seeded Maison menu by reading from the five `public_*` views via the anon Supabase client. Delete `lib/mock-menu.ts`. The diner page becomes the first feature that actually proves the multi-tenant data model end-to-end. Cart state stays in-memory (no orders yet — that's the next spec). No table-session validation yet — that's the spec after.

### Why this is next
- It's the smallest possible read-only feature that exercises every piece of the foundation: `public_*` views, default-deny RLS for anon, the typed Supabase client, server components fetching, and the shape contract with the existing UI components.
- Catches any bug in the view definitions, anon grants, or join paths before we layer writes (orders) on top.
- Lets us see real Romanian copy + lei pricing in the UI — a tangible milestone for review.

### User role(s) affected
- **Anon** (diner) — reads `public_restaurants`, `public_categories`, `public_items`, `public_item_options`, `public_item_option_choices`. No writes anywhere.
- No authenticated role changes.

### Pages / routes
- `/r/[slug]/table/[tableCode]` — converted from mock to real read.
- All other routes untouched.

### Data model changes
**None.** All five views already exist from spec #1.

### API / server actions
No mutating actions. New server-only data layer:
| file | export | purpose |
|---|---|---|
| `lib/menu/types.ts` | `Restaurant`, `Category`, `Item`, `ItemOption`, `ItemOptionChoice` (camelCase, UI-shaped) | Client-facing shapes the existing menu components already expect |
| `lib/menu/load.ts` | `loadDinerMenu(slug)` | Server-only function: fetches restaurant + nested categories/items/options/choices in **one batched round-trip**, maps snake_case → camelCase, returns shaped data or `null` if restaurant not published |
| `lib/menu/format.ts` | `formatBani(value, currency, locale)` | Currency formatter. `1450, 'ron', 'ro-RO'` → `"14,50 lei"`. Used in ItemCard, ItemDetail, OrderBar, and the dashboard later. |

`loadDinerMenu` strategy — minimize round-trips:
1. `public_restaurants` by `slug` → 1 row or none. Return `null` on none.
2. `public_categories` by `restaurant_id` + nested `public_items` (Supabase nested select syntax). 1 round-trip.
3. `public_item_options` by `item_id IN (...)` + nested `public_item_option_choices`. 1 round-trip.

Three round-trips total. Could be done in fewer with a more complex nested select, but three is fine and easier to debug.

### Supabase / RLS impact
- **No new policies.** Anon already has SELECT on the five views from spec #1.
- **Verifying** anon access during build: a check script (`scripts/verify-anon-read.ts`, not committed in this spec — out of scope) would log into the anon client and try to read each view. For this spec, manual browser test of `/r/maison/table/T1` against a deployed-style preview is enough.

### Stripe / payment impact
None.

### Security rules
- The diner page uses the **anon-keyed** server client (`lib/supabase/server.ts`). Service role is never touched here — the diner has no authority that could justify bypassing RLS for menu reads.
- The page is a **server component** that runs on the server; no Supabase keys leak to the browser.
- The cart remains client-side state via `CartProvider`. Prices for display only — the eventual order action (next spec) will re-fetch and re-compute prices from the DB. Browser cart is never trusted.
- No PII reaches the diner. `public_restaurants` exposes `support_email`/`support_phone` because they're already public-facing on a printed menu / website.
- Unknown `tableCode` is **not validated** in this spec — it's passed through as a display string ("Table T1"). Real table validation lands with the session spec, where unknown codes return "Ask staff to open your table".
- Unknown / unpublished `slug` → `notFound()` (404).

### Component / shape changes
| component | change |
|---|---|
| `ItemDetail.tsx` | Currently has **hardcoded** `OPTION_GROUPS` (Size, Extras). Rewrite to render dynamically from the item's `options` (an array of `ItemOption`, each with its own `choices`). If the item has no options, hide the chip section entirely and show only the price + "Add to order" button. |
| `ItemCard.tsx` | Change `item.price` (was a `string` formatted like `"$14"`) to `item.priceBani` (integer). Use `formatBani` for display. |
| `OrderBar.tsx` + `CartProvider.tsx` | `CartLine.total` becomes `totalBani`. Display via `formatBani`. Existing `size` / `extras` fields stay (the data model supports them; they're now driven by the chosen `ItemOption` selections). |
| `MenuTile.tsx` | No change — already takes a category-shaped object. |
| `Footer.tsx` | Use `restaurant.name` (already passed in). No menu link wiring changes (those are static category names from the design). |
| `GlobalNav.tsx` | Receives `restaurant.navLinks` — same shape. We compute it from `categories.map(c => c.name)` so it matches the real categories. |

**Allergens display** — `ItemDetail` gets a small caption row: "Contains: gluten, dairy" if the item has allergens, hidden otherwise. Sentence case per the brand voice.

**Empty states** (graceful, no error):
- Restaurant has no categories → footer-only page with a small "Menu coming soon" placeholder.
- Category has no items → category tile renders alone (header + tagline + hero image), no item grid.

### Edge cases
- `is_published = false` → views return nothing → `notFound()`.
- `is_accepting_orders = false` (kill-switch) → render menu read-only with a single sticky banner: "We're not taking orders right now." Add-to-cart still works locally (no real harm — order placement isn't wired yet); when orders land in the next spec, the action will reject.
- Network / DB error on fetch → throw → Next renders the nearest `error.tsx`. We add `app/r/[slug]/table/[tableCode]/error.tsx` with a "Couldn't load the menu — please try again" message and a refresh button.
- Item with `is_available = false` is filtered out by the view, never appears.
- Item has options but all options have `is_required = false` → "Add to order" works without picking any choice; required options block "Add to order" until satisfied (already the configurator's contract; just data-driven now).
- An item's `options` come back empty — render the configurator without any chip groups; just the description + allergens + Add button.

### Performance
- Server-side fetch: three Supabase round-trips, all parallelizable after the first (need the restaurant id and item ids).
- Page rendered dynamically per request (`dynamic = 'force-dynamic'`). ISR / revalidation is a future optimization once menu CRUD lands.
- No N+1: items + options + choices are batched, not fetched per-item.

### Done criteria
- `lib/mock-menu.ts` deleted.
- `/r/maison/table/T1` renders the seeded Maison menu: 3 categories (Starters / Mains / Desserts), 9 items with Romanian names + lei pricing.
- Tapping "Pappardelle" opens the configurator with the real Mărime + Extra option groups and choices, with correct price deltas (`+15,00 lei`, etc.).
- Adding items to the cart still surfaces the floating `OrderBar` with the right total in lei.
- `/r/unknown/table/T1` returns 404.
- `is_accepting_orders = false` (test by toggling the column in SQL editor) shows the banner.
- `npm run typecheck` and `npm run build` green.
- Manual browser test: dev server up, page loads in < 1s with no console errors.

### File plan
```
lib/
  menu/
    types.ts                                 ← NEW: UI-shaped types
    load.ts                                  ← NEW: loadDinerMenu(slug)
    format.ts                                ← NEW: formatBani helper
  mock-menu.ts                               ← DELETE
app/r/[slug]/table/[tableCode]/
  page.tsx                                   ← UPDATED: server fetch + notFound
  DinerMenu.tsx                              ← UPDATED: drives off loaded data
  error.tsx                                  ← NEW: friendly fetch error fallback
components/menu/
  ItemDetail.tsx                             ← UPDATED: dynamic option groups + allergens
  ItemCard.tsx                               ← UPDATED: formatBani for price
  OrderBar.tsx                               ← UPDATED: formatBani
  CartProvider.tsx                           ← UPDATED: totalBani; same API shape otherwise
  AcceptingOrdersBanner.tsx                  ← NEW: tiny ribbon when kill-switch is on
```

### Out of scope (next specs, in this order)
1. **Table session lifecycle** — QR scan opens session in `staff_open_required` (default) or `auto_open_on_scan` mode; cookie set; validation on order placement.
2. **Order placement (cash / pay-later first, Stripe second)** — server action validates session + recomputes prices + writes `orders` and `order_items` via service role.
3. **Stripe checkout** — payment intent, webhook → `paid` → KDS ticket.
4. **KDS realtime** — `/dashboard/kitchen` subscribes to `order_items` filtered by station.
5. **Dashboard CRUD** — menu / tables / sessions / orders / settings.
6. **Invite staff flow**.

### Step-by-step runbook
| # | Who | Step |
|---|---|---|
| 1 | **You** | Approve this spec or note changes ("approved" or tweaks). |
| 2 | Me | Write all files in the file plan; verify `npm run typecheck` + `npm run build` are green; run the dev server and smoke-test `/r/maison/table/T1`. |
| 3 | **You** | Open `http://localhost:3000/r/maison/table/T1` — confirm Romanian copy, lei prices, and Pappardelle's real options. Try toggling `update public.restaurants set is_accepting_orders = false where slug = 'maison';` in the SQL editor to see the banner. Flip it back. |
| 4 | Me | Fix anything broken; advance to next spec (table session lifecycle). |

### Awaiting approval
Reply **"approved"** or tell me what to change. Things you might want to push back on:
- **Three round-trips** vs one big nested select — three is debuggable; one is faster. Default: three.
- **Allergens display** — yes/no.
- **Banner copy for kill-switch** — current draft is "We're not taking orders right now." Open to better.
- **ISR / caching** — currently `dynamic = 'force-dynamic'`. Could add `revalidate = 60` to cache for 1 min, with the cost that menu edits take up to a minute to appear.

---

## Completed: Replace mock diner menu with real Supabase reads
*Diner page renders real Maison + Aroma data via `public_*` views. Dynamic option groups (Mărime, Gătire, Cantitate, Lapte, Adaos). Allergens row. Kill-switch banner. Romanian chrome via tiny `LocaleProvider`/`translator`. Migration 0003 added anon SELECT grants on base menu tables. Seed rewritten to upsert restaurants + wipe child tables only — preserves owner bindings on re-run.*

---

## Current task: Diner menu v2 — mobile-first redesign + ordering UX essentials

### Why this is happening before sessions / orders
The current diner page is photography-first marketing chrome on top of an ordering app — wrong shape. On a phone (where 99% of diner traffic lives), the giant per-category `MenuTile` heroes burn half the screen, the configurator is desktop-shaped, and there's no quantity control or cart edit. Diners can't actually order well, which makes everything downstream (sessions, Stripe, KDS) feel premature. Fixing this now is cheap (UI only, no schema/RLS changes) and unblocks confidence in everything that follows.

### Goal
Replace the current diner UI with a **mobile-first, scannable, fast** ordering experience. Same backend, same data load. Better information density, real quantity controls, an order tray that works, sticky category navigation that doesn't fight the content, and a configurator that doesn't feel like a website modal. Desktop is a graceful expansion — not the design target.

### User role(s) affected
- **Diner (anon)** — entire interaction redesigned.
- Staff / dashboard — **not touched** in this spec.

### Pages / routes
- `/r/[slug]/table/[tableCode]` — same route, fully rebuilt visually.
- No new routes.

### Data model / API / Supabase / RLS / Stripe impact
**None.** Same `loadDinerMenu`, same `public_*` views, same anon access.

### The new layout (mobile-first description, top to bottom)

```
┌──────────────────────────────────────┐  ◀── 56px restaurant header (sticky)
│ ◆ Maison         Masa T1     [ 🔍 ] │      brand · table · search toggle
├──────────────────────────────────────┤
│ Aperitive · Principale · Deserturi…  │  ◀── 44px category chip rail (sticky,
│      ─────────                       │      horizontal scroll, active underline)
├──────────────────────────────────────┤
│ ┌──┐  Antricot      Alegerea ⋯       │  ◀── compact item row
│ │░░│  Maturat 30 zile, unt cu        │      80×80 thumb · name+tag · desc · price · +
│ └──┘  măduvă.            195,00 lei +│
│ ┌──┐  Biban de mare                  │
│ │░░│  Fenicul, măsline, lămâie.      │
│ └──┘                     145,00 lei +│
│ …                                    │
├──────────────────────────────────────┤
│  2 articole · 240,00 lei      [Vezi] │  ◀── floating order bar (fixed bottom)
└──────────────────────────────────────┘
```

When an item is already in the cart, the `+` button becomes a `−  1  +` stepper inline on the row. Tapping the thumbnail or item name opens the configurator modal.

**Desktop / tablet** (≥ 768px): same structure, two-up grid of item rows. Above 1280px the row stretches but never grows beyond a comfortable line length; we use a `max-w-grid` constraint. No second hero. No huge whitespace. The Apple-tight Display headlines are reserved for the restaurant header and the configurator's item name — that's it.

### Components — adds, replaces, deletes
| component | change |
|---|---|
| `RestaurantHeader.tsx` | **NEW.** Sticky 56px top bar: brand mark, table badge ("Masa T1"), search icon toggle. Replaces the role the old `GlobalNav` played for diners. Auth-gated `/dashboard` links are gone — irrelevant to a diner. |
| `CategoryChipRail.tsx` | **NEW.** Horizontal scrollable chip strip below the header. Active chip auto-syncs to the section the diner scrolled to (IntersectionObserver). Tapping a chip smooth-scrolls to that section. |
| `SearchInput.tsx` | **NEW.** Inline search across `name + description + tag`. Filter is client-side over the already-loaded menu — instant, no extra fetch. Empty result shows "Nimic găsit". |
| `DietaryFilters.tsx` | **NEW.** Small chip row above the items: `Vegetarian` · `Vegan` · `Fără gluten` · `Fără lactate`. Reads `tag` + `allergens`. Multi-select, OR semantics. |
| `ItemRow.tsx` | **NEW.** Compact row layout — replaces `ItemCard`. 80px thumbnail (image_url if present, else gradient), name + optional inline tag chip, 2-line description (truncated), price right-aligned, quantity stepper / add button. Same row used on all breakpoints; grid changes column count, not row internals. |
| `ItemDetail.tsx` | **REWRITTEN.** Bottom sheet on mobile, centered modal at ≥ 768px. Adds quantity stepper at the bottom. Chips are larger touch targets with stable layout (no per-row centering quirks). "Add to order" shows running total. Required groups visibly badged. |
| `OrderBar.tsx` + tray | **REWRITTEN.** Tray expands to show: each line with quantity stepper, edit (re-opens configurator), remove. Subtotal · VAT 9% · Total breakdown. "Plasează comanda" CTA + the (per-restaurant) min-order ribbon when below. |
| `CartProvider.tsx` | **EXPANDED.** Lines now have `quantity`. Identical lines (same `itemId` + same `selections`) merge. New API: `setQuantity(index, n)`, `removeAt(index)`, `editAt(index, line)`. Setting `n=0` removes. |
| `RestaurantFooter.tsx` | **REPLACES** `Footer`. Minimal: support contact + allergen note + © line. No placeholder link columns. |
| `MenuTile.tsx` | **DELETED.** Per-category hero is gone. Category sections still have a small section heading (centered, smaller, 24px not 40px). |
| `SubNav.tsx` | **DELETED.** Replaced by `CategoryChipRail`. |
| `GlobalNav.tsx` | **DELETED.** Replaced by `RestaurantHeader` (diner-specific, no Sign-in button, no /dashboard link). |
| `AcceptingOrdersBanner.tsx` | unchanged — still shown when `!isAcceptingOrders`. |

### Cart behaviour (clever bits)
- **Merging.** Adding "Antricot · Mediu rar" twice produces one line with `quantity: 2`, not two lines.
- **Different selections = different lines.** "Antricot · Mediu rar" and "Antricot · Bine făcut" are two lines.
- **Stepper UX.** On the row: `+` if not in cart; `−  N  +` if in cart with quantity N. On `−` at quantity 1, removes the line.
- **Edit from tray.** Tapping a line opens the configurator pre-filled with that line's selections; "Save" replaces the line.
- **Persistence.** Cart lives in `sessionStorage` keyed by `restaurant_id + tableCode`. Survives accidental refresh, not cross-table.

### Search + filters (clever bits)
- **Diacritic-insensitive** match. Searching "papanas" finds "Papanași". (`String.normalize('NFKD').replace(/\p{Diacritic}/gu, '')` on both sides.)
- **Per-category filter highlight.** When the diner has a search query / dietary filter active, category chips fade out the ones with zero matches.
- **No empty categories rendered.** If filtered to zero results in a section, the section header is suppressed.

### Responsive breakpoints
- `< 640px` (mobile): single column item list, bottom-sheet configurator, full-width order bar.
- `640–1023px` (tablet): two columns, bottom-sheet configurator still (it's better on touch).
- `≥ 1024px` (desktop): two columns inside a max-width container, configurator becomes a centered modal.
- Sticky elements stack: header (56) + chip rail (44) + (optional) search bar (52) = max 152px of sticky chrome.

### Performance / a11y
- IntersectionObserver for active-category sync — no scroll listener.
- All buttons keyboard-focusable; visible focus ring (`outline: 2px solid #0071e3`).
- Configurator traps focus while open, returns focus to the opening row on close.
- Sticky elements have `prefers-reduced-motion` respect (no smooth scroll for those users).
- All copy still passes through `t()`.
- `Image` placeholder: still gradient until photography lands. When `item.imageUrl` is set, we use `next/image` with `sizes` hints.

### What is NOT in this spec
- Real food photography (`image_url` support is wired, but uploading photos = future Dashboard CRUD spec).
- Order placement / "Plasează comanda" still does nothing (next spec — table sessions + order action).
- Stripe.
- KDS.
- Dashboard redesign (dashboard is staff-facing, separate aesthetic, untouched).

### Edge cases
- Empty menu (`is_published` but no categories yet) → "Meniul vine în curând." + restaurant header still renders.
- Search yields nothing → "Nimic găsit. Resetează filtrele." with a clear-all button.
- Item in cart becomes unavailable mid-session (mock for now; real path lands with orders) → on next mount the tray shows a small "indisponibil" hint and disables the line.
- Configurator's required group not chosen → CTA is disabled; tap shows the missing group name.
- Min-order not met → CTA disabled, ribbon "Minim 15,00 lei pentru a comanda".
- Cart restored from sessionStorage but server-side menu has changed (e.g. an item was deleted) → silently drop unknown line IDs, keep the rest.
- Stuck network → existing `error.tsx` still catches the load failure.

### File plan
```
app/r/[slug]/table/[tableCode]/
  DinerMenu.tsx                       ← REWRITTEN — orchestrates new layout
  page.tsx                            ← unchanged (loader is fine)
  error.tsx                           ← unchanged
components/menu/
  RestaurantHeader.tsx                ← NEW
  CategoryChipRail.tsx                ← NEW
  SearchInput.tsx                     ← NEW
  DietaryFilters.tsx                  ← NEW
  ItemRow.tsx                         ← NEW (replaces ItemCard.tsx)
  ItemDetail.tsx                      ← REWRITTEN
  OrderBar.tsx                        ← REWRITTEN (tray subtotal/VAT/total + stepper)
  CartProvider.tsx                    ← EXPANDED (merge, quantity, edit)
  RestaurantFooter.tsx                ← NEW (replaces Footer.tsx)
  AcceptingOrdersBanner.tsx           ← unchanged
  LocaleProvider.tsx                  ← unchanged
  ItemCard.tsx                        ← DELETED
  MenuTile.tsx                        ← DELETED
  SubNav.tsx                          ← DELETED
  GlobalNav.tsx                       ← DELETED
  Footer.tsx                          ← DELETED
lib/menu/i18n.ts                      ← + new strings (search, filters, vat, subtotal, etc.)
```

### Done criteria
- `/r/maison/table/T1` on a real phone (or 360×800 DevTools) shows: compact header, sticky chip rail with all 4 categories, scannable item rows with thumbnails and "+" buttons, prices in `lei`. Scrolling auto-updates the active chip. Tapping a chip jumps smoothly.
- Tap `+` on Espresso → row shows `−  1  +`; tap `+` again → `−  2  +`. Order bar shows `2 articole · 24,00 lei`.
- Tap an item with options (Antricot) → bottom sheet with `Gătire` chips, default `Mediu rar` selected, quantity stepper, "Adaugă în comandă · 195,00 lei". Switch to `Bine făcut` and add → new line. Switch back to `Mediu rar` and add → quantity goes to 2 on the existing line.
- Open order tray → see each line with stepper + remove, subtotal · VAT 9% · total.
- Type "papanas" in search → only "Papanași" remains.
- Toggle "Vegetarian" filter → only items with tag matching show.
- Resize browser from 1440 → 360 → no horizontal scroll, no layout breakage.
- `npm run typecheck` and `npm run build` green.
- Cart persists across page refresh (same table) and resets across tables.

### File-level acceptance details
- Every new component has a one-line top comment explaining its role.
- No emoji in UI strings.
- All visible strings go through `t()`.
- All prices go through `formatPrice()`.
- No hardcoded colors — only Tailwind tokens defined in `tailwind.config.ts`.

### Step-by-step runbook
| # | Who | Step |
|---|---|---|
| 1 | **You** | Approve or push back. |
| 2 | Me | Build everything in the file plan; `npm run typecheck` + `npm run build` green; smoke-test at three viewport widths. |
| 3 | **You** | Visit `/r/maison/table/T1` on your phone (or DevTools mobile mode). Try adding items, opening the configurator, toggling filters, searching, scrolling between categories. |
| 4 | Me | Fix anything you flag, then move to **table session lifecycle** so "Plasează comanda" actually does something. |

### Awaiting approval
Reply **"approved"** or tell me what to change. Specific calls I made that you might want to flip:
- **Cart persistence** — `sessionStorage` (survives refresh, not browser close). Alternative: `localStorage` (survives close too). Default: sessionStorage — feels right for a single sitting.
- **Search trigger** — toggled via a 🔍 icon in the header, not always-visible. Default: toggle to save space.
- **Dietary filters set** — `Vegetarian` · `Vegan` · `Fără gluten` · `Fără lactate`. Anything you'd add (e.g. "Picant", "Pește")? Tell me and I'll wire it.
- **`+` action without options** — adds 1 instantly, no modal. Items WITH options always open the configurator first. Default behavior — say if you want all items to open the configurator (slower but more deliberate).

---

## Current task: Portion (weight/volume) on items + menu audit pass

### Feature goal
- Show **gramaj** for food (e.g. `220 g`, `1,2 kg`) and **capacity** for drinks (e.g. `250 ml`, `0,5 l`) so the diner sees exactly what they get. Reduces order mistakes and improves trust.
- Show allergens on the item-detail sheet (already in the DB; just surface clearly).
- Drop the table-code badge from the diner header — the table is encoded in the URL/session and the diner already knows where they're sitting; printing "Masa T1" on the bar is dashboard chrome, not diner chrome.
- Sweep the diner menu for UI + functional bugs found in this pass.

### User role affected
- **Diner** — sees richer item info (portion + allergens) and a less cluttered header.
- **Owner/manager** — will eventually edit `weight_grams` / `volume_ml` from the dashboard (separate spec; for v1 we set values via SQL/seed).

### Pages/routes affected
- `/r/[slug]/table/[tableCode]` and every component under `components/menu/*`.

### Data model changes (migration `0005_item_portion.sql`)
- `items.weight_grams  integer null` — for food. Must be `> 0` if set. Sane upper bound `<= 100000` (100 kg) to catch typos.
- `items.volume_ml     integer null` — for drinks. Must be `> 0` if set. Sane upper bound `<= 50000` (50 L).
- `check (weight_grams is null or volume_ml is null)` — an item is *either* food *or* drink; never both (a "1 burger + 0.5 L cola" combo would model two items).
- Extend `public.public_items` view to expose both columns. Anon already has SELECT on the base table (per `0003_anon_menu_grants.sql`), so no extra grant work — the policy is unchanged.
- Multi-tenant safety: columns are on `items`, which already carries `restaurant_id` + tenant-match trigger from `0001_init.sql`. No new policies needed. RLS unchanged.

### API/server actions needed
- None for this pass. Read-only surfacing through the existing `loadDinerMenu()` path.

### Supabase/RLS impact
- Migration adds two nullable columns and a CHECK constraint. RLS policies and grants unchanged.
- `public.public_items` view extended with the two new columns (SECURITY INVOKER preserved).

### Stripe/payment impact
- None.

### Security rules
- Both columns are public information (printed on Romanian menus by law for many categories) — no leak risk.
- Server is authoritative on pricing; portion is display-only and *never* trusted from the client.

### Audit findings & fixes (bundled with this change)
1. **Table number in header** — removed per user request. `RestaurantHeader` no longer takes `tableCode`.
2. **Category section IDs were slugified from `c.name`** — two categories with similar names could collide (a real risk once multi-tenant seed data grows). Switched to `c.id` (UUID) so collisions are impossible.
3. **`CategoryChipRail` re-subscribed the IntersectionObserver on every render** because `sectionIds` was a fresh array each render. Memoized `chips` / `sectionIds` in `DinerMenu` so identity is stable across renders that don't change the menu shape.
4. **Wrong-chip-highlight on tap** — already fixed in the previous turn (sticky-chrome offset + IO suppression during programmatic scroll).
5. **`AcceptingOrdersBanner` was `sticky top-nav`** (44px) but the actual header is 56px tall — banner sat half-behind the header. Re-anchored as a non-sticky ribbon placed *above* the sticky header so it sits at the page top, not in stacking-context limbo. Z-order simplified.
6. **`EmptyMenu` / `EmptyResults` strings were hard-coded** (Romanian only). Both now route through `t()` so English-locale restaurants get English copy.
7. **`ItemRow` had dead `totalQty` placeholder line** — removed.
8. **`loadDinerMenu` queried `public_item_option_choices` without scoping by `item_option_id`** — over-fetch (RLS still keeps it tenant-safe, but pulled choices from every published restaurant). Scoped by the option ids we just resolved.
9. **Search button `aria-label`** said "Caută în meniu…" (the placeholder) when search was *closed* — confusing for screen readers. Now uses dedicated `open_search` / `close` keys.

### Edge cases
- Item with both `weight_grams` and `volume_ml` set → DB CHECK rejects. UI never has to handle this state.
- Item with neither set → portion line is simply not rendered. Nothing breaks.
- `weight_grams >= 1000` is displayed as `kg` (1 decimal); `< 1000` as `g` (integer). `volume_ml >= 1000` as `l` (1 decimal); `< 1000` as `ml` (integer). Romanian decimal separator.
- Search index does NOT include portion — the diner is not going to type "220g". Keeping the haystack lean.
- Allergens already render on the detail sheet ("Conține: gluten, lactate") — unchanged here.

### Done criteria
- `npm run build` green.
- Migration applies cleanly on local Supabase (`supabase db reset`). New columns visible via `\d public.items` and via `select … from public.public_items`.
- An item with `weight_grams = 220` shows `220 g` under its description on the row and inside the detail sheet.
- An item with `volume_ml = 500` shows `500 ml`; one with `volume_ml = 1500` shows `1,5 l`.
- An item with neither shows no portion line.
- Diner header no longer shows `Masa <code>` next to the search icon.
- Tapping any category chip lands the user *inside* that section under the sticky chrome, and the same chip stays highlighted after the smooth scroll settles.

### Out of scope (next pass)
- Dashboard editor for `weight_grams` / `volume_ml`.
- Structured `is_vegan` / `is_vegetarian` flags (current implementation still uses the free-text `tag` column — fine for v1).
- "Plasează comanda" wiring — still a no-op button by design; comes with the table-session-lifecycle spec.

---

## Current task: Owner dashboard — menu CRUD + analytics overview

### Goal
Give the restaurant owner (and manager) a simple, fast, mobile-respectful dashboard to (a) add/edit/delete menu items and (b) see what's selling, what isn't, and how revenue is trending. No fluff — three KPI cards, one chart, one top/bottom list, one menu-management page. That's it.

### Feature → business goal mapping
- Add/edit menu items → "Increase restaurant revenue" + "Improve operational control" (owner doesn't need a developer to add a product).
- Toggle item availability → "Reduce order mistakes" (sold-out items hidden instantly from the diner menu).
- Top sellers → "Increase revenue" (double down on what works, promote it).
- Bottom sellers → "Increase revenue" / "Reduce waste" (cut dead weight; rework or remove).
- Profit per item → "Increase revenue" (find low-margin best-sellers, raise prices or cut cost).
- 14-day revenue chart → "Improve operational control" (catch dips early).

### User role(s) affected
- `owner`, `manager` → full read + write on the dashboard and menu pages.
- `waiter`, `kitchen`, `bar` → can read overview KPIs/charts but **cannot reach `/dashboard/menu/*`** (server-side guard redirects to `/dashboard`). RLS would already block their writes; UI just hides the surface.
- Anon / wrong-tenant users → middleware sends them to `/sign-in` or `/dashboard/no-access` exactly as today.

### Pages / routes
- `/dashboard` — rewrite: overview with KPIs + 14-day sales chart + top/bottom 5 items.
- `/dashboard/menu` — list items grouped by category; toggle availability; row links to edit.
- `/dashboard/menu/new` — add item form (owner/manager only).
- `/dashboard/menu/[id]` — edit item form (owner/manager only); delete here too.

### Data model changes
- Migration `0006_item_cost.sql`:
  - `items.cost_bani integer null` — owner-internal cost-of-goods. Used for margin/profit computations.
  - CHECK `cost_bani is null or (0 <= cost_bani <= 10_000_000)`. Bound prevents 6-digit-RON typos.
  - **Not** added to `public_items` view — diners never see cost.
- No new tables. No new enums. No RLS changes (existing `items_write_owner_manager` policy already covers writes).

### API / server actions
All in `lib/dashboard/actions.ts`, all `"use server"`:
- `createItem(formData)` — owner/manager only. Validates name/price/category. Insert.
- `updateItem(formData)` — owner/manager only. Re-validates tenancy (item.restaurant_id must equal active membership).
- `deleteItem(formData)` — owner/manager only. Hard delete; relies on FK `on delete set null` from `order_items.item_id` (so order history survives).
- `toggleItemAvailability(formData)` — owner/manager only. Single-column update.

Each action calls `revalidatePath` on the affected dashboard route and uses `redirect()` for navigation. Every action re-fetches the active membership server-side rather than trusting form fields — the form's `restaurant_id` is treated as advisory; the server re-derives it from the cookie.

### Analytics queries (server-only, `lib/dashboard/analytics.ts`)
All scoped by `restaurant_id` (active membership). Empty-state safe (zero orders → zero KPIs, no crashes).
- **`getKpis(restaurantId, tz)`** — today vs yesterday: revenue, order count, AOV. Filters orders by `paid_at >= today_local` (interpreted in the restaurant's timezone).
- **`getDailyRevenue(restaurantId, tz, days=14)`** — array of `{day:'YYYY-MM-DD', revenue_bani, order_count}`. Used by the SVG line chart.
- **`getTopBottomItems(restaurantId, days=30, limit=5)`** — joins `order_items` by `item_id` (NULL `item_id` rows excluded — those are items deleted post-order; their revenue still counted in totals but they don't appear in top/bottom). Returns `{top: [...], bottom: [...]}`. Both lists carry `units_sold`, `revenue_bani`, `profit_bani` (NULL if cost unknown).

Excludes `status in ('cancelled','refunded')` everywhere — only paid/preparing/ready/served orders count toward revenue.

### Supabase / RLS impact
- New column gated by existing `items` SELECT and write policies. Members can read; owner/manager can write. Anon never sees `cost_bani` (not in the view).
- All analytics queries run as the **authenticated** Supabase client (cookie-bound). RLS handles tenant isolation automatically.

### Stripe / payment impact
None.

### Security rules
- Every `/dashboard/menu/*` page does a server-side `getActiveMembership()` check AND a role-allowlist check (`['owner','manager']`). Failing either redirects.
- Every server action does the same role check before issuing SQL. Defense in depth: the RLS policy would already block, but we want a clean redirect and `app.audit()` row, not a Postgres error.
- Form `restaurant_id` is treated as untrusted — server re-derives it from the cookie and rejects mismatches.
- Items deleted via the dashboard cascade-keep order history: `order_items.item_id` is `on delete set null`, so analytics on past orders survive item deletion (using `name_snapshot`).
- Owner-only `cost_bani` is not in any anon-facing view; checked by grep before merge.

### Edge cases
- Zero orders ever → KPIs render as `—`, chart shows a flat zero baseline with a "No data yet" hint, top/bottom lists show an empty state.
- Currency mismatch (restaurant changes currency) → blocked by existing trigger; not reachable from here.
- Item created with `cost_bani = null` → profit columns render `—` instead of `0`.
- Member is `waiter` / `kitchen` / `bar` and types `/dashboard/menu` manually → redirected to `/dashboard` (no flash, no client-side gate).
- Two managers edit the same item simultaneously → last write wins. No optimistic locking in v1; updated_at is informational only.
- `name_snapshot` on order_items means item rename doesn't retroactively rename history. Top/bottom rendering shows the **current** item name (via `items.name`) for clarity, falling back to `name_snapshot` if the item was deleted.

### Done criteria
- `npm run build` green.
- Authenticated owner of `maison` sees `/dashboard` with: today's revenue / orders / AOV KPI cards; 14-day chart; top/bottom 5 lists.
- `/dashboard/menu` lists all items grouped by category. Toggle availability with one click.
- "Add item" creates a new row in `items` for the active restaurant; redirects back to the list.
- "Edit item" updates name/price/cost/description/availability/category.
- "Delete item" removes the row; order history (if any) is preserved (FK `set null`).
- Signed in as a `waiter`/`kitchen`/`bar` member, `/dashboard/menu` redirects to `/dashboard`. Action calls return early with no SQL.
- Signed-out user on any `/dashboard/*` path is bounced to `/sign-in` by existing middleware.
- All pages render acceptably on a 375px-wide phone (single-column layout, no horizontal scroll).

### Out of scope (next pass)
- Category CRUD UI — owners must seed categories via SQL for now; can be ticked off once the menu CRUD is solid.
- Image upload (Supabase Storage) — items still take an image URL string; uploader is its own spec.
- Time-range picker on analytics (last 7 / 30 / 90 days) — fixed 14d + 30d for now.
- Profit-margin sort / filter on the menu list.
- CSV export.
- Realtime updates on the overview — Server-Component fetch is fresh-on-navigation, which is fine for now.

---

## Current task: Real-time diner menu sync + per-item images

### Feature goal
1. **Realtime menu sync** — when the owner toggles `is_available`, edits, deletes, or adds an item from the dashboard, every diner with the menu open sees the change within ~1 second, with no page refresh. Reduces order mistakes and keeps price/description in sync with what the diner will be charged.
2. **Per-item images** — owner can upload a photo per item from the dashboard. Image lives in Supabase Storage, scoped to the restaurant. The diner already renders `image_url` if present.

### User role affected
- **Diner** — passive beneficiary.
- **Owner / manager** — gets upload UI in `MenuItemForm`; existing edit/toggle flows trigger realtime broadcasts.

### Pages/routes affected
- `/r/[slug]/table/[tableCode]` (adds realtime subscription)
- `/dashboard/menu/new` and `/dashboard/menu/[id]` (image field)
- `components/menu/*`, `components/dashboard/MenuItemForm.tsx`, `lib/dashboard/actions.ts`, `lib/menu/load.ts`

### Data model changes
- `0008_menu_realtime.sql`:
  - `restaurants.menu_version bigint not null default 0`.
  - `app.bump_menu_version(p_restaurant_id uuid)` — SECURITY DEFINER bumper.
  - `app.t_bump_menu_version()` trigger fn — reads new/old restaurant_id, calls bumper.
  - AFTER INSERT/UPDATE/DELETE triggers on items, categories, item_options, item_option_choices.
  - Add `public.restaurants` to `supabase_realtime` publication.
- `0009_menu_images_storage.sql`:
  - `menu-images` bucket (public, 5 MiB cap).
  - 4 RLS policies on `storage.objects` for that bucket: SELECT for anon+auth, INSERT/UPDATE/DELETE for auth where first path segment is a restaurant the user owns/manages.

### Why bump a counter instead of subscribing to items/categories directly
- Anon SELECT policy on `items` requires `is_available = true`. When the owner sets it false, Realtime drops the event for anon (post-row fails RLS). Subscribing to `restaurants` (always anon-visible when `is_published = true`) avoids this.
- 1 channel, 1 refetch path. `router.refresh()` re-runs the server component → reuses `loadDinerMenu`.

### API/server actions needed
- `uploadItemImage(formData)` — owner/manager. ≤ 5 MB; MIME jpeg/png/webp; uploads to `menu-images/<restaurant_id>/<item_id>/<random>.<ext>`; writes URL to `items.image_url`; best-effort deletes prior object.
- `clearItemImage(formData)` — owner/manager. Deletes storage object + nulls `image_url`.
- `createItem` / `updateItem` extended to handle optional `image` File + `image_remove` flag.

### Supabase/RLS impact
- Realtime: `restaurants` joined into `supabase_realtime`. Anon policy unchanged.
- Storage: 4 RLS policies on `storage.objects` bucket-scoped. Path-prefix check enforces tenancy.
- Base-table RLS unchanged. Triggers are SECURITY DEFINER.

### Stripe/payment impact
- None.

### Security rules
- Anon realtime channel. RLS gates events.
- Image uploads tenant-scoped at three layers: server-action role check, server-side restaurant_id injection, storage RLS path-prefix re-check.
- Size + MIME validated before storage call.
- Random suffix in path prevents URL enumeration.

### Edge cases
- Owner mid-edit while diner refreshes — dashboard not subscribed, unaffected.
- Configurator open when item deleted — stale sheet stays until dismissed; hard-close on missing id is a follow-up.
- Cart contains a just-disabled/deleted item — line stays; order-placement spec will surface "no longer available".
- Realtime WS unavailable — page degrades to current refresh behavior.
- Image upload fails after item create — item still created; owner retries.
- Replacing an image — old deleted after new saved; delete failure logged, not blocking.

### Done criteria
- Side-by-side `/r/maison/table/T1` + `/dashboard/menu`: toggle Activ → diner reflects within ~2 s, no refresh.
- JPEG upload → appears on diner row + detail sheet. Replace works.
- 10 MB rejected.
- Cross-tenant upload blocked by storage RLS.
- `npm run build` green.

### Out of scope (next pass)
- Image transforms / resize / WebP conversion.
- Bulk reorder / category CRUD.
- Orphan-image cleanup job.
- Optimistic UI on the dashboard.

---

## Current task: Diner "Cere nota" + waiter floor UI + Web Push

### Goal
Close the loop between diner and staff. Diner taps a single button in the menu header → waiter receives it on the floor view within ~500ms, plus a real OS push (vibration + lock-screen notification) even if their browser is closed and the phone is in their pocket. First waiter to claim wins; the others see it taken.

### Feature → business goal mapping
- "Cere nota" → reduces waiter chase-down (saves 2-3 min/table), speeds up turnover. "Reduce staff workload" + "Speed up ordering/payment".
- Live floor view with first-claim → prevents two waiters going to the same table. "Reduce mistakes".
- OS push when app closed → notification still lands even if waiter pocketed the phone. The actual functional unlock that makes this not a toy.
- Audit trail (`claimed_by`, `resolved_by`) → per-waiter analytics for tips and shift performance later. "Operational control".

### User role(s) affected
- **Anon (diner)** — public, posts `requestCheck` through a service-role server action. No write access to the `notifications` table directly.
- **`owner` / `manager` / `waiter`** — read + claim + resolve notifications on `/dashboard/floor`. Register their device for push.
- **`kitchen` / `bar`** — kept out of the floor view (kitchen alerts are a separate channel; not in scope here).
- **Waiter default landing** — `/dashboard` redirects waiters to `/dashboard/floor`.

### Pages / routes
- `/r/[slug]/table/[tableCode]` — adds the "Cere nota" button into the sticky diner header.
- `/dashboard/floor` — new. Full-bleed dark UI, mobile-first. Live notification feed + floor plan tiles.
- `/dashboard` — redirects role=waiter → `/dashboard/floor`.
- Top bar: shows `Sala` link for owner/manager/waiter; hides `Overview` for waiter.

### Data model changes
Migration `0007_notifications_and_push.sql`:
- New enums: `notification_type` (`check_requested`, `help_requested`, `order_placed`), `notification_status` (`pending`, `claimed`, `resolved`).
- New table `notifications` — restaurant_id, table_id, optional table_session_id, type, status, payload jsonb, claimed_by/at, resolved_by/at. Tenant-match trigger + status-consistency CHECKs.
- New table `push_subscriptions` — user_id, restaurant_id, endpoint (unique), p256dh, auth, user_agent, last_used_at.
- Partial unique index on `notifications(table_id, type) WHERE status='pending'` — throttles spam-tap; one pending alert per table per type at a time.
- `notifications` added to `supabase_realtime` publication for live floor updates.
- RLS: notifications read by any member; insert/update by owner/manager/waiter. push_subscriptions visible only to its owner.

### API / server actions
All in `lib/staff/actions.ts`:
- **`requestCheck(formData)`** — DINER (anon). Validates slug → `public_restaurants`, then resolves table by `(restaurant_id, code)`. Resolves optional active session. Inserts notification through the admin client. Throttles via the partial unique index, returning `{ ok:true, duplicate:true }` on conflict. Fires Web Push fan-out (best-effort, never blocks).
- **`claimNotification(formData)`** — STAFF. Update-with-where-status='pending' for atomic first-claim. Returns `ok:false` if someone already took it.
- **`resolveNotification(formData)`** — STAFF. Sets status=resolved + resolved_at; auto-claims if not yet claimed.
- **`savePushSubscription(formData)`** — STAFF. Upsert on `endpoint` (admin client, to handle device-switched-user rebinding cleanly).
- **`removePushSubscription(formData)`** — STAFF. Drops the subscription for the current device.

### Web Push pipeline
- `public/sw.js` — service worker. Handles `push` and `notificationclick` events; deep-links to `/dashboard/floor`. Re-renotifies via `tag` so the lock-screen doesn't stack duplicates for the same table.
- `public/manifest.webmanifest` — PWA manifest (start_url=`/dashboard/floor`, display=standalone). Icons left empty for v1 — push works without them; PWA "Install" button needs them to light up (follow-up).
- `lib/staff/push.ts` — server-only `sendPushToRestaurant(restaurantId, payload)`. Loads all subs for the restaurant, sends VAPID-signed pushes in parallel, prunes endpoints that return 404/410.
- VAPID keys in env: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Generate with `npx web-push generate-vapid-keys`.
- Browser registers the SW + asks for permission only on tap of the "Activează push" button (no autoplay prompt). Saved sub is keyed by browser-generated endpoint string.

### Realtime + UX details
- `FloorLive` (client) subscribes to `postgres_changes` on `notifications` filtered by `restaurant_id`. On INSERT, plays a synthesized chime + vibrates, then `router.refresh()` to pull authoritative state.
- Notification cards show a live `MM:SS` timer; cards pass `> 2 min` flip to a red urgent style with a soft pulse.
- First-claim wins via WHERE-status=pending — the loser sees "Notificarea a fost deja preluată".
- Floor plan tiles light up red with a ping ring when their table has a pending alert; clear once claimed or resolved.

### Security rules
- Diner endpoint goes through service-role; no RLS bypass for anything other than the validated `(slug, tableCode)` pair. Slug resolution uses `public_restaurants` (already filtered to `is_published = true`).
- Payload sanitized: `total_bani` clamped to [0, 100,000 lei]; `payment_method` and `note` length-bounded.
- Staff actions re-resolve membership server-side; RLS provides a second layer.
- Push fan-out uses admin client to read all device endpoints for the restaurant — but VAPID-signed sends are restricted to those specific endpoints. No broadcast surface.
- VAPID private key is server-only; public key is safe to expose (it's identity, not authority).

### Edge cases
- Diner spam-taps "Cere nota" → second insert hits the unique partial index → action returns `{ok:true, duplicate:true}` with friendly message.
- VAPID keys missing → push helper logs once and silently no-ops; in-app realtime still works.
- Service worker permission denied → in-app realtime + chime + vibration still work when the dashboard is open.
- Browser doesn't support PushManager → render an "indisponibil" pill instead of a broken button.
- Two waiters tap "Preiau" within the same second → one succeeds (UPDATE matches), the other gets `ok:false` and an inline message.
- Push subscription becomes stale (user uninstalls PWA / revokes permission) → first failed send (404/410) prunes it server-side.
- Realtime channel disconnects → on reconnect, the `router.refresh()` we run for every Realtime event also runs at the next user interaction; authoritative server fetch covers any missed deltas.
- Diner pays cash and never opens the menu → the existing "ask the waiter" flow still works; nothing requires the diner to use the app.

### Done criteria
- `npm run build` green (✓).
- Migration applies cleanly (`supabase db reset`) and `notifications` appears under realtime publication.
- VAPID keys generated and added to `.env.local`. Without them, push silently disabled and rest of UX works.
- Diner on `/r/maison/table/T1` sees a "Cere nota" pill in the sticky header. Tapping it opens a bottom sheet → after "Trimite", the success toast appears in <500ms.
- Logged-in waiter on `/dashboard/floor` (with the tab open) hears a chime, feels a vibration, sees the new card in the feed and the table tile turning red.
- Same waiter with the tab closed and phone locked receives an OS push within ~1s with the table + total, and tapping it opens the floor view focused on that masă.
- "Preiau" sets `status=claimed` and the card flips style; concurrent click from a second device returns the "deja preluată" message.
- "Plată finalizată" archives the card; floor plan tile returns to neutral.
- Owner can also use the floor view; manager too.
- Kitchen/bar role member typing `/dashboard/floor` is redirected to `/dashboard`.

### Out of scope (next pass)
- Real per-user names on `claimed_by` / `resolved_by` (current UI shows first 4 chars of UUID). Needs profile / display-name fetch through `restaurant_members`.
- Per-section table assignment (one waiter responsible for tables X, Y, Z).
- Auto-escalation to manager after 3 min unclaimed.
- Help-requested + order-placed notification types (schema supports them, no UI yet).
- PWA icons (192/512) so "Add to home screen" prompt shows on Chrome.
- Bill-split UX from the diner side (cart already supports lines; this needs a per-diner sub-cart concept).
- `kitchen` / `bar` notification channels distinct from floor.

---

## Current task: Custom SMTP + transactional email infrastructure

### Why this is happening now
`lib/dashboard/team-actions.ts` invites staff via `auth.admin.inviteUserByEmail()`, which routes through **Supabase's default SMTP — capped at 2 emails per hour on the free tier and explicitly marked "for testing only" by Supabase**. The owner of Maison just hit this wall trying to invite the rest of the team. Plus every future feature that sends a transactional email (order receipt, daily owner summary, "table ready" alerts) needs an email path that is not auth-flow-bound. We solve both in one pass.

### Goal
1. **Move all Supabase Auth emails** (invite, signup confirm, password reset, magic links) onto a custom SMTP provider so the 2/hr cap goes away. No code change — Supabase dashboard config.
2. **Add `lib/email/send.ts`** — a tiny server-only helper for non-auth transactional emails (uses the same provider's HTTP API). Costs ~50 lines and unblocks every future "we need to email someone" feature.

### Provider — Resend (recommended), with single-sender fallback documented

**Default: Resend.**
- Free 3,000 emails/month, 100/day.
- Best DX on the market (clean Node SDK, instant API key, useful logs).
- Supports SMTP (Supabase Auth plugs in) AND HTTP API (our lib uses it).
- DKIM/SPF/DMARC are two DNS records away once the domain is verified.

**Caveat:** Resend free tier requires a verified domain to send to anyone besides the account owner. Until a domain is set up, Resend can only email `cristipope23@gmail.com`. Two ways through this:
- **(a) Verify a domain (recommended).** Buy a cheap domain (e.g. `smartmenu.ro`, ~€10/yr). Add the DKIM + SPF records Resend gives you. Done in 5–15 min. The product needs a real domain eventually anyway.
- **(b) Use Brevo with single-sender verification (no-domain fallback).** Brevo (formerly Sendinblue) free tier gives 300/day and lets you verify a single sender email without owning a domain. Lower polish (mail comes from your gmail address) but unblocks invites immediately.

Code uses Resend by default. If you pick Brevo, `lib/email/send.ts` switches to nodemailer + SMTP — 3-line change I will handle.

### User role(s) affected
None. Pure infrastructure. Existing flows behave the same; they just stop hitting the rate limit.

### Pages / routes
None changed.

### Data model / API / Supabase / RLS / Stripe impact
**None.** Pure environment + dashboard config + small lib addition.

### Code changes
| file | change |
|---|---|
| `package.json` | Add `resend` SDK as a dependency. |
| `lib/email/send.ts` | **NEW.** Server-only helper. `sendEmail({ to, subject, html, replyTo? })` — wraps Resend SDK. Reads `RESEND_API_KEY`, `EMAIL_FROM` from env. Throws a typed error on failure. Starts with `import 'server-only'`. |
| `lib/email/templates.ts` | **NEW (small).** A `wrap(content)` function that wraps any HTML body in a minimal brand layout (parchment background, brand mark, footer). Used by future templates; not consumed yet. |
| `.env.local.example` | Add `RESEND_API_KEY` and `EMAIL_FROM`. |
| `README.md` | Add a "Custom SMTP" setup section documenting the dashboard config steps + Resend signup steps. |

### Supabase Auth dashboard config (you do this, no code)
1. Supabase Dashboard → **Authentication → SMTP Settings → Enable Custom SMTP**.
2. Fill in:
   - Sender email: e.g. `hello@maison.ro` (or whichever verified address)
   - Sender name: `Maison`
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend` (literal string)
   - Password: your Resend API key
3. Save. Click "Send test email" — should arrive within 30 s.
4. Authentication → **Rate Limits** — bump "Emails per hour" up (default 4 with custom SMTP; safe to push to 30 for a single-restaurant test).

### Security
- Resend API key is server-only. Stored in `.env.local`, never `NEXT_PUBLIC_*`.
- `lib/email/send.ts` starts with `import 'server-only'` so an accidental client import becomes a build error (same pattern as `lib/supabase/admin.ts`).
- Supabase Auth SMTP credentials live in the Supabase dashboard only, not in our repo.
- We do not log email bodies — only `to`, subject, and Resend response id. Avoids leaking magic links into Vercel logs.

### Edge cases
- No `RESEND_API_KEY` set → `sendEmail()` throws a clear error. Auth-flow emails still work (Supabase has its own SMTP credentials in its dashboard).
- Resend domain not yet verified, trying to send to non-owner email → Resend returns 403; we surface "Email infrastructure not yet configured for this recipient" to the inviter.
- Resend daily cap hit → 429; we surface "Daily email limit reached".
- Supabase rate-limited still (configured but provider daily cap hit) → Supabase returns its own error; team-actions surfaces it.

### Done criteria
- Resend account created.
- Sending domain verified (or Brevo configured as fallback).
- SMTP credentials pasted into Supabase Auth dashboard.
- `RESEND_API_KEY` and `EMAIL_FROM` in `.env.local`.
- From `/dashboard/team`, you invite a fresh email; it lands in <30 s.
- You can send a 2nd, 3rd, 4th invite within the same hour without hitting the 2/hr wall.
- `npm run build` is green.

### Step-by-step runbook
| # | Who | Step |
|---|---|---|
| 1 | **You** | Approve, or say "use Brevo instead". |
| 2 | **You** | Sign up at <https://resend.com>. |
| 3 | **You** | (Domain path) Add and verify your sending domain — Resend gives you 2 DNS records. (No-domain path) Stop here; tell me to switch to Brevo. |
| 4 | **You** | Resend dashboard → API Keys → create one named `smart-restaurant-menu`. Copy it. |
| 5 | **You** | Supabase dashboard → Auth → SMTP Settings → enable custom SMTP. Paste values from the spec. Send a test email to yourself. |
| 6 | **You** | Bump Supabase Auth → Rate Limits → "Emails per hour" to 30. |
| 7 | Me | Add `resend` to package.json, write `lib/email/send.ts` + `lib/email/templates.ts`, update `.env.local.example` and README. Verify `npm run build`. |
| 8 | **You** | Add `RESEND_API_KEY=...` and `EMAIL_FROM="Maison <hello@yourdomain.tld>"` to `.env.local`. Restart dev. |
| 9 | **You** | Test: invite a new email from `/dashboard/team`. Confirm arrival. Invite a second one immediately to confirm the rate limit is gone. |
| 10 | Me | If anything breaks, fix it and draft the next spec (table sessions → order placement). |

### Out of scope (becomes possible AFTER this lands)
- Order receipt email to the diner.
- Daily owner summary email.
- Customer marketing emails (opt-in only, future).
- Per-restaurant branded email templates pulling `name` / `address` from the restaurants row.
- Stripe webhook → email confirmation to diner.

### Awaiting approval
Reply **"approved"** (optionally with "use Brevo instead") and I will execute. Things you might want to flip:
- **Provider**: Resend (default) vs Brevo (no-domain fallback).
- **`EMAIL_FROM` display**: `Maison <hello@maison.ro>` vs your real domain (you can replace later).
- **`lib/email/send.ts` scope**: tiny wrapper only (default) vs also include a typed registry of templates (`sendOrderReceipt`, `sendOwnerSummary`) — those naturally land with their owning specs; no need to pre-build.

---

## Current task: Category management (owner-editable categories)

### Why this is happening now
Today `categories` rows can only be created/edited via raw SQL — `MenuItemForm` even surfaces a literal "creați o categorie din baza de date" message when none exist. Every new restaurant onboarding needs an engineer for the first 5 minutes of setup, and existing owners can't reorganize their menu (split "Aperitive" into "Aperitive reci" + "Aperitive calde", rename "Drinks" to "Băuturi", reorder for seasonal changes). This is the single biggest blocker to onboarding a second restaurant without ops involvement.

### Goal
Owners and managers can create, rename, reorder, and delete categories from `/dashboard/menu` itself — no separate page, no SQL. Deletes are gated to protect existing items.

Out of scope (next task): category image, theme, hero colors, is_active toggle (we have hard delete instead for v1).

### User role(s) affected
- **`owner`**, **`manager`** — full CRUD on categories within their restaurant.
- **`waiter`**, **`kitchen`**, **`bar`** — no access (already redirected away from `/dashboard/menu`).
- **Anon** (diner) — sees new categories appear / disappear / reorder within ~1s via the existing `menu_version` realtime channel (no schema work needed; the `categories_bump_menu_version` trigger from migration 0008 already covers this).

### Pages / routes
- **`/dashboard/menu`** — extended. Each category section becomes editable: rename + reorder ↑/↓ + delete. Above the list: a single "Adaugă categorie" button that opens a small inline form (name + optional tagline). Below the last category: same button repeated for ergonomics if the menu is long.
- No new routes. No new layout.

### Data model changes
**None.** The `categories` table already has every column we need (`name`, `tagline`, `position`, `is_active`, `restaurant_id`, timestamps). We will populate `name` and `tagline` from the form; `position` is auto-assigned to `max(position)+1` on create; `is_active` stays `true` (the kill-switch story can wait — for v1 delete = hard delete).

### API / server actions needed
New file: **`lib/dashboard/category-actions.ts`** — same shape as `lib/dashboard/actions.ts`. All actions:
1. Resolve active membership server-side.
2. Assert role is `owner` or `manager`.
3. Validate input.
4. Issue SQL via authenticated client (RLS = defense in depth).
5. `revalidatePath("/dashboard/menu")` + `revalidatePath("/dashboard")`.

| action | inputs | behavior |
|---|---|---|
| `createCategory` | `name` (≤80 chars, required), `tagline` (≤200 chars, optional) | INSERT with `position = (select coalesce(max(position),0)+1 from categories where restaurant_id=$1)`. Returns `{ ok, id? }`. |
| `renameCategory` | `id`, `name`, `tagline?` | UPDATE name + tagline. Verifies `restaurant_id` matches active. |
| `deleteCategory` | `id` | Counts items with `category_id=$1 AND restaurant_id=active`. If `> 0`, returns `{ ok: false, code: "HAS_ITEMS", itemCount: N }`. Otherwise DELETE. |
| `reorderCategory` | `id`, `direction` ∈ `"up" \| "down"` | Reads current position, finds the neighbour at `position ± 1` (next lower/higher actual sibling, not literally `pos±1` since gaps can appear after deletes). Swaps positions in two sequential UPDATEs. No-op at edges. |

Return shape: each action returns a `{ ok: true } \| { ok: false, error: string, code?: string, itemCount?: number }`. The form pages call them as plain async functions (not via `<form action={...}>`) so they can render the error inline instead of bouncing through the Next.js error boundary — same pattern as `claimNotification` / `markStationServed`.

### Supabase / RLS impact
**None.** Existing RLS on `categories`:
- `categories_read_anon` — anon SELECT scoped to published restaurants.
- `categories_write_member` — INSERT/UPDATE/DELETE limited to members with role `owner` or `manager` of the matching `restaurant_id`.
Both already in `0002_rls.sql`. The bumper trigger `categories_bump_menu_version` (0008) automatically bumps `restaurants.menu_version` on every CRUD → diner page reactively refreshes via `MenuRealtimeRefresher`.

### Security rules
- Server actions never trust `restaurant_id` from form input — always resolved via `getActiveMembership()`.
- `name` and `tagline` length-bounded server-side (80 / 200).
- `direction` validated as exact `"up"` or `"down"`.
- `deleteCategory` always re-counts items at the DB layer right before delete (TOCTOU window narrows to ms).
- RLS is the second line; if a server action ever leaks (e.g. role check bypassed in a refactor), the DB still refuses cross-tenant writes.

### Edge cases
- **Empty menu on first open**: `MenuItemForm`'s "no categories" branch goes away. Instead `/dashboard/menu` shows a polished empty state with a single "Adaugă prima categorie" button.
- **Delete with items**: server returns `HAS_ITEMS`; UI shows "Categoria conține N produs(e). Mută-le în altă categorie sau șterge-le întâi.". The confirm dialog stays open with that message instead of resolving.
- **Reorder at edge**: tapping ↑ on the first category or ↓ on the last is a server-side no-op (returns `{ ok: true }`); UI disables the button visually.
- **Concurrent reorder race**: two managers swap the same pair simultaneously → second swap reads stale neighbour position → swap completes but order is "wrong" relative to the user's intent. Acceptable: a third tap fixes it, and we don't have a real-time conflict UI yet. Documented in spec.
- **Rename to duplicate name**: allowed (no unique constraint on `name`). The diner already disambiguates by section ordering.
- **Position gaps**: deleting a middle category leaves a gap (e.g. 1, 3, 4). Reorder reads neighbours by `ORDER BY position ASC LIMIT 1` rather than `position = ours - 1`, so gaps are harmless. We do NOT rewrite all positions to be dense — would only matter under millions of categories.
- **Tagline visibility**: tagline shows up in the diner-side `SectionHeader` (italic, under the name). Owner sees a preview-style note in the rename dialog so they know what they're writing for.
- **Last category deletion**: allowed (if empty). Owner sees the empty state again.

### Done criteria
- `npm run build` green.
- From `/dashboard/menu` as owner: click "Adaugă categorie" → enter name `Vinuri roșii` → it appears at the bottom of the list, items section empty.
- Click "Editează" (or rename icon) → change to `Vinuri` → name updates inline (page revalidates).
- ↑/↓ buttons swap with neighbour; first/last category has its edge button disabled.
- Delete on empty category → confirm → category disappears.
- Delete on category with items → confirm dialog turns red with "Categoria conține N produs(e)…", blocks delete.
- Open `/r/maison/table/T1` in a second tab → category changes (add / rename / reorder / delete) appear within ~1s via the existing menu_version channel.
- Manager (not owner) can do everything; waiter typing `/dashboard/menu` still redirects to `/dashboard`.

### Code files touched
| file | change |
|---|---|
| `lib/dashboard/category-actions.ts` | **NEW.** 4 server actions described above. |
| `lib/dashboard/menu.ts` | Extend `listMenu` return shape to include `tagline` per category. |
| `app/dashboard/menu/page.tsx` | Convert each `<section>` into an editable `<CategorySection>` client component; add `<AddCategoryButton>` above and below the list; polished empty state. |
| `components/dashboard/CategorySection.tsx` | **NEW.** Header row with name + tagline + ↑/↓ + Edit + Delete; body keeps the existing items list. |
| `components/dashboard/CategoryFormSheet.tsx` | **NEW.** Bottom sheet (mobile) / centered modal (desktop) for create + rename. Same shape, two modes. |
| `components/dashboard/DeleteCategoryButton.tsx` | **NEW.** Confirm dialog that displays the items-count guard when the server returns `HAS_ITEMS`. |
| `components/dashboard/MenuItemForm.tsx` | Drop the "no categories" branch — replaced by the new empty state on the page. |

### Out of scope (next pass)
- Category `is_active` toggle (hide from diner without deleting).
- Category image / hero colors / theme (`tile_theme`) — the schema supports them but the UI doesn't yet. Worth a separate "Brand & visual" spec.
- Drag-and-drop reorder (Up/Down is good enough for typical 5–15 categories).
- Move-items-to-another-category from the delete confirm (today we redirect the owner to do it manually).
- Bulk operations (delete multiple, reorder by typing positions).
- Category-level analytics on the overview page.

### Awaiting approval
Reply **"approved"** and I execute. Things you might want to flip:
- **Tagline field**: include (default) vs drop (simpler; you can keep using empty taglines).
- **Delete with items**: block (default) vs "move to another category" picker (more UX, more code).
- **Sheet vs modal**: bottom sheet on mobile + centered modal on desktop (default) vs always-centered modal.

---

## Current task: Waiter productivity stats on Sumar (dashboard summary)

### Feature goal
Show owners/managers a glanceable ranking of waiters by productivity on the
main dashboard summary page, so they can spot who is carrying the floor and
who is lagging. Supports goals: **reduce staff workload (by reallocating)**,
**improve operational control**, and **increase revenue** (by recognising
top performers and coaching the rest).

### User role(s) affected
- `owner`, `manager`: see the new section on `/dashboard`.
- `waiter`, `kitchen`, `bar`: unaffected — they don't see `/dashboard`.

### Pages / routes affected
- `app/dashboard/page.tsx` — render the new section underneath the existing
  "Atenție — vânzări mici" / "Produse care nu s-au vândut deloc" blocks.
- No new route. No diner-facing change.

### Data model changes
**None.** The productivity signal is already in the schema:

- `orders.table_session_id → table_sessions.id`
- `table_sessions.claimed_by → auth.users.id` (set the moment a waiter
  claims the table from the floor view — see migration 0026)
- `restaurant_members(user_id, role)` tells us which `claimed_by` ids
  belong to staff of this restaurant
- Waiter display name = email from `auth.users` (same fallback the team
  page already uses; no profile name field exists yet — out of scope to
  add one for this feature)

### API / server actions needed
One new server-only analytics function:

```ts
// lib/dashboard/analytics.ts
export type WaiterRow = {
  userId: string;            // claimed_by
  name: string;              // email (or "(fost membru)" when no longer on team)
  isCurrentMember: boolean;  // false if they left the restaurant
  ordersServed: number;      // count of paid, non-cancelled orders
  revenueBani: number;       // sum of total_bani
};

export type WaiterProductivity = {
  top: WaiterRow[];       // up to 3, sorted desc by revenueBani
  bottom: WaiterRow[];    // up to 3, sorted asc by revenueBani — only
                          //   waiters who served ≥1 order in the window
                          //   AND are still on the team
  zero: WaiterRow[];      // current waiters with 0 orders in window
};

export async function getWaiterProductivity(
  restaurantId: string,
  days: number,        // reuses the existing range selector window
  now?: Date,
): Promise<WaiterProductivity>;
```

Query plan:
1. Pull paid + non-cancelled orders in the window with their
   `table_session_id`.
2. Pull the matching `table_sessions` to get `claimed_by` per session.
   Drop orders whose session has `claimed_by IS NULL` (counter / unclaimed
   table) — they shouldn't penalise any specific waiter.
3. Aggregate by `claimed_by`: orders served + revenue sum.
4. Pull `restaurant_members` filtered to `role = 'waiter'` for this
   restaurant. (Owners/managers who claim tables count too — include
   them under their role badge.)
5. Resolve names via the existing admin `listUsers` pattern from
   `lib/dashboard/team.ts` (factor out a `getEmailsByUserId(userIds)`
   helper so both call sites share it — first call to it is here, so
   small refactor is justified).
6. Bucket into `top`, `bottom`, `zero` per the type above.

Reuse the existing `RANGE_OPTIONS` selector — same window as the sales /
peak-hours charts.

### Supabase / RLS impact
- No new tables, no new policies.
- The query runs server-side via the authenticated SSR client. RLS already
  scopes `orders` and `table_sessions` by membership, so the join stays
  tenant-safe.
- `auth.users` email lookup uses the admin client, same pattern as
  `lib/dashboard/team.ts`. The server action is invoked only from a route
  already gated to `owner|manager` (see existing redirects in
  `app/dashboard/page.tsx`).

### Stripe / payment impact
None.

### Security rules
- Only `owner` and `manager` see the section — enforced by the existing
  `/dashboard` redirect rules (waiter → floor, kitchen → kitchen, bar
  → bar).
- No waiter ids or emails are exposed to the diner app.
- Past members (`restaurant_members` row removed) keep their historical
  contribution visible to the owner — that's the whole point of the
  retrospective view — but they're labelled `(fost membru)` and never
  appear in the "bottom" list (you can't coach someone who left).

### UI
New component `components/dashboard/WaiterRankList.tsx`. Lightweight,
matches the existing `ItemRankList` visual rhythm so the page reads as
one coherent dashboard.

Layout under the existing item-rank section:

```
Productivitate chelneri          ultimele {days} de zile

🥇 Maria P.                       42 comenzi   ·   3.840 lei
🥈 Andrei M.                      31 comenzi   ·   2.910 lei
🥉 Ioana R.                       28 comenzi   ·   2.620 lei

Atenție — mai puține comenzi servite
   Vlad D.                         4 comenzi   ·     410 lei
   Cristina B.                     2 comenzi   ·     180 lei

Fără comenzi servite în această perioadă
   Radu I., Elena S.
```

Rules:
- Hide the whole section if the restaurant has zero waiter activity AND
  zero current waiters (i.e. solo owner with no team).
- Use the medal glyphs (🥇🥈🥉) only on the top-3 row — easy to scan.
  No emojis anywhere else (per repo style).
- Show `email` truncated to local-part if no display name available
  (e.g. `maria.popescu` from `maria.popescu@…`). Avoid showing full
  emails in a glanceable widget.
- Currency formatting reuses the same `currency` / `locale` props the
  rest of the dashboard already threads through.

### Edge cases
- **Session never claimed**: order has session with `claimed_by IS NULL`.
  Don't attribute. Don't surface as "unknown waiter" — that's noise.
- **Waiter left mid-window**: still counted in `top`; never in `bottom`;
  labelled `(fost membru)`. Their `restaurant_members` row is gone, so
  detection is "userId not present in current waiters set".
- **Owner / manager claimed a table** (they can use floor view too):
  count them, label their row with their role (`(manager)`). Keeps the
  list honest — if the owner is doing 60% of the work, that's a signal.
- **Identical revenue tie**: secondary sort by orders served, then by
  email asc. Deterministic, so the list doesn't flicker on refresh.
- **Range window = 7 / 14 / 30 / 90 days**: same selector, same window
  semantics — `paid_at >= windowStart`, non-cancelled.
- **Restaurant has only one waiter**: show them under "Top" only; hide
  "Atenție" + "Fără comenzi" sub-blocks (nothing to compare against).

### Done criteria
- [ ] `lib/dashboard/analytics.ts` has `getWaiterProductivity` + types.
- [ ] Email-resolution helper extracted from `lib/dashboard/team.ts` and
      shared (so we don't duplicate the `listUsers` pagination loop).
- [ ] `components/dashboard/WaiterRankList.tsx` renders top / bottom /
      zero blocks with the layout above.
- [ ] `app/dashboard/page.tsx` calls the new fetcher in the same
      `Promise.all` as the other analytics queries.
- [ ] Section hides cleanly when no waiter data exists.
- [ ] `npm run build` is clean.
- [ ] Manual check in `npm run dev`: select 7d / 14d / 30d / 90d and
      confirm the list reorders correctly; close a session and verify
      its waiter's count went up.
- [ ] `lib/database.types.ts` untouched (no schema change).

### Code files touched
- `lib/dashboard/analytics.ts` — new fetcher + types
- `lib/dashboard/team.ts` — extract shared `getEmailsByUserId` helper
- `components/dashboard/WaiterRankList.tsx` — new component
- `app/dashboard/page.tsx` — wire the section in

### Out of scope (next pass)
- A dedicated `/dashboard/team/performance` page with per-waiter trend
  charts, shift-by-shift breakdowns, tips/upsell rates.
- "Average order value per waiter" — meaningful but easy to misread
  (waiters at upscale-menu tables look better automatically); add later
  with a coaching guide.
- Adding a `display_name` column to `restaurant_members` so we don't
  rely on email local-parts.
- Realtime updates of the productivity panel (current dashboard refresh
  on visibility-change is good enough for an owner glance).

### Awaiting approval
Reply **"approved"** and I execute. Things you might want to flip:
- **Metric primary sort**: revenue (default — what an owner cares about)
  vs orders served (rewards hustle independent of table value).
- **Show owner/manager who claim tables**: include (default — honest
  picture) vs filter to `role = 'waiter'` only (cleaner but hides
  reality when the owner is on the floor).
- **Top / bottom size**: 3 / 3 (default) vs 5 / 5 (more detail, less
  glanceable).
- **Past members**: keep visible with `(fost membru)` (default) vs hide
  entirely (cleaner, but their contribution disappears from history).

---

## Pending: Diner-side language toggle (RO ⇄ EN) with owner-entered translations

### Goal
Foreign diners read the menu in English. Restaurant owners type the
English translation of each item, category, and option themselves in
the dashboard — guaranteed accuracy, no external service, no recurring
cost, owner stays in full control of the brand voice. Today every
diner sees Romanian regardless of who they are.

Supports goals: *improve diner trust and convenience*, *speed up
ordering*, *reduce staff workload* ("what does sarmale mean?" answered
in writing), *increase revenue* (tourists order more when they
understand the menu), *operational control* (owner owns the wording).

### User roles affected
- **Diner** (public, unauthenticated). Gains the visible RO/EN toggle
  in the top-right of the header and bilingual menu rendering.
- **Owner / manager**. Gains EN input fields next to RO in the menu
  forms (category, item). They write translations; nothing is auto-filled.

### Pages / routes affected
- `/r/[slug]/table/[tableCode]` (diner menu) — toggle in header,
  bilingual rendering with RO fallback when EN is empty.
- `/dashboard/menu/new` and `/dashboard/menu/[id]` (item form) — EN
  fields for `name`, `description`.
- `/dashboard/menu` (category create/rename sheet) — EN fields for
  category `name` and `tagline`.

### Translation source (decided)
**Owner enters translations in the dashboard.** No LLM, no third-party
translation API. Each translatable field has a sibling `_en` column.
When the diner is in EN locale, the loader returns the `_en` value if
non-null, otherwise falls back to the canonical RO value. Empty EN
fields render the RO value — never blank.

### Data model changes
New migration `supabase/migrations/0030_menu_en_columns.sql`:
- `categories`: add `name_en text` (nullable), `tagline_en text` (nullable).
- `items`: add `name_en text` (nullable), `description_en text` (nullable).
  *(`tag` skipped — see "Simplest config" below.)*
- *(option_groups / option_choices skipped — see "Simplest config" below.)*
- No defaults, no `NOT NULL` constraints — every existing row keeps its
  data, every new row works without setting these.
- No new RLS work: the same row-level policies already permit reading
  these columns alongside their RO siblings, and writes flow through
  the same owner/manager-gated server actions.

`lib/database.types.ts` is updated in the same commit to match.

Option groups and option choices have **no dashboard editor today**
(seeded only). The columns are added now so the diner-side rendering
path is uniformly bilingual, but the dashboard inputs for them are
**out of scope for v1** — a tiny option editor will land with whatever
spec eventually adds it. Until then, those translations can be inserted
manually via SQL or seeded.

### Allergens
Allergens are an enum-keyed string array (`gluten`, `dairy`, `eggs`, …)
stored on `items.allergens`. They're translated **statically in
`lib/menu/i18n.ts`**, not per restaurant:
- Add allergen keys (`allergen_gluten`, `allergen_dairy`, `allergen_eggs`,
  `allergen_nuts`, `allergen_peanuts`, `allergen_soy`, `allergen_fish`,
  `allergen_shellfish`, `allergen_sesame`, `allergen_mustard`,
  `allergen_celery`, `allergen_sulphites`, `allergen_lupin`,
  `allergen_molluscs`) — full RO and EN sets.
- `ItemDetail.tsx` currently calls `item.allergens.join(", ")` raw; we
  swap it for `item.allergens.map(a => t(\`allergen_\${a}\`)).join(", ")`
  so allergens render translated regardless of locale.
- The `MenuItemForm.tsx` `ALLERGEN_OPTIONS` array stays Romanian — that
  pane is owner-only, RO is fine there.

### API / server actions needed
- `lib/menu/load.ts` — `loadDinerMenu(slug, locale?)` accepts a locale.
  When non-canonical, walks the loaded shape and overrides
  `category.name`, `category.tagline`, `item.name`, `item.description`
  with their `_en` siblings if present (else keep RO). Single read
  query — the new columns just get added to existing `SELECT` lists.
- `lib/menu/load.ts` ITEM_COLS / CATEGORY_COLS — append the new `_en`
  columns.
- Server actions for category create/rename and item create/update —
  accept `name_en` / `description_en` / `tagline_en` form fields
  (empty string → store as `null`). Same owner/manager auth gate
  as the existing fields.

### UI changes
- **`components/menu/LanguageToggle.tsx`** (new) — segmented control
  `RO | EN` rendered in the header top-right.
  - Reads current locale from `useLocale()`.
  - On click: writes a `diner_locale=ro|en` cookie (path `/r/`,
    `SameSite=Lax`, `Max-Age=2592000`), then `router.refresh()`.
    No loading spinner needed — the refresh is a normal Server
    Component re-render against the same DB rows; sub-second.
- **`app/r/[slug]/table/[tableCode]/page.tsx`** — read the
  `diner_locale` cookie via `cookies()`, default to
  `restaurant.locale` (currently `ro-RO`), pass into `loadDinerMenu`
  and `<LocaleProvider locale={...}>`.
- **`components/menu/LocaleProvider.tsx`** — no API change; still
  receives `locale` as a prop, the value just now comes from the cookie
  when set.
- **`components/menu/HeroCover.tsx`** — mount `<LanguageToggle />` in
  the existing top-right cluster. Keep it compact so it doesn't fight
  the cart pill on small screens.
- **`components/menu/ItemDetail.tsx`** — swap raw allergen rendering
  for the translated version (see Allergens section).
- **`components/dashboard/CategoryFormSheet.tsx`** — add two extra
  inputs (`name_en`, `tagline_en`) under the existing Romanian ones,
  labelled clearly as English with a placeholder like *"Optional —
  shown when diners switch to EN"*. Empty → `null` server-side.
- **`components/dashboard/MenuItemForm.tsx`** — add two extra inputs
  (`name_en`, `description_en`) in the existing "Detalii produs"
  section, each visually grouped with its Romanian sibling (RO on one
  row, EN on the row below with smaller label "English (optional)").

### Supabase / RLS impact
- Migration adds five nullable text columns across four tables.
- No new RLS policies needed; the existing row policies cover the new
  columns automatically.
- Run via the standard workflow: `npx supabase migration list` → file
  appears as `local=0030 remote=<blank>` → `npx supabase db push` →
  re-verify list, regenerate types.

### Stripe / payment impact
None.

### Security rules
- Cross-tenant isolation is unchanged. The `_en` columns are scoped by
  the same `restaurant_id` FK already on each table.
- Owner / manager gate on writes is enforced by the existing menu
  server actions; the new fields ride in the same `formData` and are
  treated identically.
- The `diner_locale` cookie is purely a display preference; it carries
  no authority. Forging it does nothing more than show EN to a diner.
- Kitchen tickets (`order_items.name_snapshot`,
  `order_items.options_snapshot`) continue to be written from the
  server's fresh DB read, which always uses the canonical RO `name` /
  `label`. The cook never sees an English name on the ticket regardless
  of which language the diner ordered in. (This is critical — staff
  read RO, diners can read either.)

### Edge cases
- **EN cookie set but no EN translations exist on this menu** —
  everything falls back to RO seamlessly. The toggle still appears and
  is clickable; the experience is just "the menu happens to be RO".
- **Owner saves EN with leading/trailing whitespace or empty string** —
  server action trims; empty string stored as `null` so the fallback
  path triggers cleanly. (Empty string in DB would falsely look like an
  intentional translation.)
- **Diner mid-cart switches locale** — cart references items by id, so
  the cart re-renders the same items with new labels. No state loss.
  Order placement still snapshots RO names server-side.
- **Owner edits the RO name but forgets to update EN** — the stale EN
  string still serves. This is the expected trade-off of manual
  translations; owner can clear the EN field to fall back to current
  RO at any time. (A future iteration could surface "EN out of sync"
  warnings in the dashboard; out of scope.)
- **Diner accidentally types the URL on desktop / clears cookies** —
  default locale is the restaurant's configured `locale` (today
  `ro-RO`), so the page renders RO until they tap EN.
- **Option group / option choice has no dashboard EN editor in v1** —
  those columns exist and are read by the loader, but until the editor
  ships the diner sees Romanian option labels regardless of locale.
  This is acceptable for v1 because the most visible foreign-diner
  pain is dish names + descriptions, not option labels.

### Done criteria
- Toggle visible top-right of `/r/maison/table/T1` on mobile + desktop;
  RO highlighted by default; tap EN flips the entire visible page
  (header, category chips, item rows, item detail modal, cart screen,
  checkout copy, allergen names).
- Cookie persists across navigation within `/r/`; flipping back to RO
  restores Romanian.
- Migration 0030 applied to the linked Supabase project (verified via
  `npx supabase migration list` showing `local=0030 remote=0030`).
- `lib/database.types.ts` includes all five new columns.
- Dashboard menu form: editing a Maison item and entering EN values
  for name + description, then refreshing the diner page in EN, shows
  the entered translations. Clearing the EN field falls back to RO.
- Dashboard category sheet: same, for `name_en` and `tagline_en`.
- Kitchen view (`/dashboard/kitchen`) for an order placed in EN locale
  still shows Romanian dish names and option labels on the ticket.
- Allergens render in the correct language on the item detail modal.
- `npm run build` clean; no console errors on either locale.

### Files touched (preview)
- **New:** `supabase/migrations/0030_menu_en_columns.sql`,
  `components/menu/LanguageToggle.tsx`.
- **Edited:** `lib/database.types.ts`, `lib/menu/load.ts`,
  `lib/menu/i18n.ts` (allergen strings), `lib/menu/actions.ts` (or
  wherever item / category create/update lives — discover during
  implementation), `app/r/[slug]/table/[tableCode]/page.tsx`,
  `components/menu/HeroCover.tsx`, `components/menu/ItemDetail.tsx`
  (allergen render), `components/dashboard/CategoryFormSheet.tsx`,
  `components/dashboard/MenuItemForm.tsx`.

### Simplest config (locked in per user request)
The user asked for the lightest practical version. Locked decisions:
1. **Toggle**: segmented `RO | EN` chips — clearest affordance, one tap.
2. **Fallback when EN missing**: render RO transparently — no badges,
   no warnings, the diner just sees the RO string.
3. **Dashboard layout**: stacked directly under each RO field with a
   small "English (optional)" label — owner reads RO, types EN, done,
   in the same scroll position. No tabs, no second screen.
4. **Tag translation**: **skipped.** Tags are 1–2 words and often
   universal (a restaurant can simply choose tag wording that works in
   both languages — "Popular", "Vegan", "New" / "Nou"). Saves one
   input per item for the owner.
5. **Option groups / option choices**: **DB columns also skipped for
   v1**, not only the dashboard editor. Option groups don't have a
   dashboard editor yet, and adding columns we don't fill anywhere is
   dead surface. We'll add them in the same migration that introduces
   the option-group editor.

Net surface for the owner: **two new fields on the item form, two on
the category form. That's it.**

### Awaiting approval
Reply **"approved"** and I execute. If you want any of the locked
decisions above flipped, just tell me which one — otherwise I proceed
with the config above.

---

## In progress: Option group / choice EN translations (extends RO ⇄ EN toggle)

### Goal
Item options were deferred from the original RO ⇄ EN spec ("not visible
to most foreign diners, no editor exists, will land with the option
editor"). In practice the option panel inside the item-detail modal
remains 100% Romanian — group names ("Mărime", "Lapte", "Extra",
"Gătire", "Adaos", "Cantitate") and choice labels ("Fără lapte", "Lapte
de vacă", "Anșoa", "Ulei de busuioc extra", "Pahar 175ml"…) — which
breaks the bilingual promise the toggle now makes. Closing that hole.

Supports same goals as the parent spec: *diner trust*, *speed*,
*revenue*. Specifically: foreign diners can no longer be hard-blocked
on a required option group whose words they can't read.

### User roles affected
- **Diner**: option labels render in EN when the locale cookie is `en`.
- **Owner / manager**: no UI work in this slice. There is still no
  dashboard editor for option groups; translations land via seed /
  manual SQL until that editor ships. Acceptable because options are a
  fixed, small set on the v1 seed menus.

### Pages / routes affected
- `/r/[slug]/table/[tableCode]` — `ItemDetail.tsx` option chips show EN.
- No dashboard surface in this slice.

### Data model changes
New migration `supabase/migrations/0034_options_en_columns.sql`:
- `item_options`: add `name_en text` (nullable).
- `item_option_choices`: add `label_en text` (nullable).
- Re-issue the `public_item_options` and `public_item_option_choices`
  views to expose the new columns (same `select-columns-explicitly`
  pattern as 0031). No row-set change, `security_invoker = true`
  preserved.

New migration `supabase/migrations/0035_seed_option_en_translations.sql`:
- Idempotent EN backfill of every option group + choice seeded for
  Maison and Aroma, matched by `(restaurant_id, parent_name, name)`
  so re-runs and future renames don't double-write.

`lib/database.types.ts` updated in the same commit.

### API / server actions needed
- `lib/menu/load.ts` — extend `OPTION_COLS` with `name_en` and
  `CHOICE_COLS` with `label_en`. Reuse the existing `pickEn` helper to
  apply EN-with-RO-fallback when the diner locale starts with `en`.
- No new actions; the deferred dashboard editor will own writes later.

### Supabase / RLS impact
- Two new nullable columns. The existing row policies on `item_options`
  and `item_option_choices` already cover them (no policy diff).
- Views are SECURITY INVOKER; the same `is_published` + `is_available`
  join filter chain holds.

### Stripe / payment impact
None.

### Security rules
- Cross-tenant isolation unchanged (no new FK, no new policy).
- Kitchen tickets still snapshot RO into `order_items.options_snapshot`
  — see parent spec. The cook never sees EN regardless of diner locale.

### Edge cases
- **EN value missing on a choice** → falls back to canonical RO, same
  as items today.
- **Whitespace-only EN in DB** → `pickEn` already trims and falls back.
- **Mid-cart language flip** → cart references choices by id; labels
  re-render with the active locale. No state loss.

### Done criteria
- Migration 0034 + 0035 applied (`local=0035 remote=0035` in
  `npx supabase migration list`).
- `lib/database.types.ts` carries `name_en` / `label_en`.
- Opening any Maison item with options (Pappardelle, Burrata, Antricot,
  Mămăligă, Espresso, Vin alb de casă) on EN locale renders English
  group names + choice labels. Flipping to RO restores Romanian.
- Aroma's "Lapte" option on Flat white reads English in EN.
- Existing RO behaviour unchanged when locale != EN.
- `npm run build` clean.

### Files touched
- **New:** `supabase/migrations/0034_options_en_columns.sql`,
  `supabase/migrations/0035_seed_option_en_translations.sql`.
- **Edited:** `lib/menu/load.ts`, `lib/database.types.ts`.

---

## Pending: Waiter-side language toggle (RO ⇄ EN) for the floor view

### Goal
The same RO/EN flip the diner sees lands on `/dashboard/floor`. A
foreign chelner reads every notification, table tile, action sheet,
and order-detail panel in English — including the product names of the
food the diner ordered. Lets restaurants staff non-Romanian-speaking
servers during peak tourist season without rewriting the app per
language, and shortens the loop when a diner asks "what's in this
dish?" — the chelner reads the EN name straight off their tablet.

Supports goals: *reduce order mistakes* (chelner reads the same EN
name the diner saw in the menu), *speed up ordering/payment*, *reduce
staff workload* (no mental translation step), *improve restaurant
operational control* (owner hires the best chelner, not the most
bilingual one).

### User roles affected
- **Waiter / owner / manager** on the floor view. Gains a visible
  RO/EN toggle in the floor header. Choice persists across refreshes
  and the home-screen-installed PWA via a cookie.

### Pages / routes affected
- `/dashboard/floor` (chelner floor view). Toggle in the header next
  to the PushSetup widget. Every UI string + every order-line product
  name flips locale.
- No change to `/dashboard/kitchen` or `/dashboard/bar` in this iteration
  — those stations stay Romanian. Kitchen tickets explicitly snapshot
  RO so cooks never see EN regardless of locale (parent spec rule).

### Translation source (decided)
**Cookie-driven, server-rendered, reuses existing `_en` columns.**
- UI strings: a new `lib/staff/i18n.ts` mirrors the diner translator
  (`lib/menu/i18n.ts`) — same shape, separate string table because the
  staff vocabulary diverges sharply from the diner one. RO is canonical.
- Order line names: server-side overlay against `items.name_en` keyed
  on `order_items.item_id`. Misses (item deleted, no EN typed yet) fall
  back to `order_items.name_snapshot` (canonical RO). The same overlay
  already powers the diner's "My bill" sheet via `loadSessionBill`, so
  the bill panel inside the action sheet is consistent end-to-end.
- Option selection labels: still rendered from `options_snapshot` (RO).
  Adding EN there requires the snapshot to carry both languages at
  order time — punted to a future migration; the rest of the floor
  view is fully bilingual without it.

### Data model changes
None. The migrations from the diner translation track (0030–0035)
already provide `items.name_en`. No new columns, no new RLS work.

### API / server actions needed
- `lib/staff/locale.ts` — server-only helper that reads the
  `staff_locale` cookie and returns `"ro-RO" | "en-US"`. Defaults to
  RO. Mirrors the diner cookie mechanism (different name + path).
- `lib/staff/i18n.ts` — string table + `staffTranslator(locale)`.
- `lib/staff/notifications.ts::listActiveNotifications(..., locale?)`
  — accepts the resolved locale. When `en-*`, performs a single
  `items` lookup against the distinct item ids touched by the loaded
  orders and stitches `nameEn` onto each `StaffOrderLine`. The RO
  `name` snapshot is always populated.
- `lib/staff/actions.ts::getTableBillForStaff(tableId, locale?)` —
  forwards locale to `loadSessionBill`, reusing the existing EN
  overlay there.

### Client components
- **New:** `components/staff/StaffLanguageToggle.tsx` — segmented
  RO/EN pill, cookie writer, `router.refresh()` on flip. Sized for the
  dark floor header (white-on-transparent chips).
- **Edited:** `components/staff/FloorLive.tsx` — accepts `locale` prop,
  runs `staffTranslator(locale)` once, threads `t` + `isEn` + `locale`
  through every subcomponent. Order-line lists render `line.nameEn ??
  line.name` when EN is active. Currency / time formatting use
  `en-US` vs `ro-RO` `Intl` locales for thousand separators and
  AM/PM-vs-24h.
- **Edited:** `components/staff/PushSetup.tsx` — accepts `locale`,
  renders every state ("checking", "blocked", "active", "configure")
  via the staff translator.
- **Edited:** `app/dashboard/floor/page.tsx` — resolves the locale
  server-side via `getStaffLocale()`, places the toggle in the header,
  passes the locale to `listActiveNotifications` and downstream.

### Security rules
- Cookie is a UI preference only. No security boundary: the staff
  membership + RLS already gate every staff-only read, regardless of
  what locale the client requests.
- The EN-overlay query runs as the authenticated user (same RLS path
  as the rest of `listActiveNotifications`). Items belonging to a
  different restaurant are invisible by row policy, so the lookup
  can't leak cross-tenant translations.

### Edge cases
- **Item deleted after the order was placed** → `item_id` is null;
  `nameEn` stays null; UI falls back to `name_snapshot` (RO).
- **Item exists but `name_en` empty** → trimmed-empty filter skips it;
  same RO fallback.
- **Cookie missing** → defaults to RO so existing chelners see no
  change.
- **Locale flip mid-session** → `router.refresh()` re-renders the
  server tree; the bill panel re-fetches via its existing effect (now
  keyed on `locale`).

### Done criteria
- Floor view header shows a `RO | EN` chip pair beside push.
- Tapping EN flips every chrome string (eyebrows, banner, station
  pills, action-sheet copy, bill panel, push widget, error toasts).
- Product names inside "Vezi comanda" / "Order details" render the
  English `items.name_en` value when available; missing translations
  fall back to RO without breaking layout.
- Currency / clock formatting follow the active locale.
- `npm run build` clean. Existing RO behaviour unchanged when the
  cookie is absent.

### Files touched
- **New:** `lib/staff/i18n.ts`, `lib/staff/locale.ts`,
  `components/staff/StaffLanguageToggle.tsx`.
- **Edited:** `app/dashboard/floor/page.tsx`,
  `components/staff/FloorLive.tsx`, `components/staff/PushSetup.tsx`,
  `lib/staff/notifications.ts`, `lib/staff/actions.ts`.

### Follow-up: Kitchen / Bar prep boards, push payloads, option labels
This pass extends the same `staff_locale` cookie to the prep boards and
to push notifications, and translates the option-group / option-choice
labels that show under each order line.

- **Migration:** `supabase/migrations/0036_push_subscription_locale.sql`
  adds a nullable `locale` column to `push_subscriptions`. The push
  fan-out resolves a per-device payload based on that column; missing /
  NULL falls back to RO so legacy rows keep working. The column is
  stamped by `savePushSubscription` (subscribe time) AND by a
  fire-and-forget call from `StaffLanguageToggle` after every flip, AND
  by a server-side `syncStaffPushLocaleForCurrentUser` invoked on every
  `/dashboard/floor` render to cover subs that pre-date the column.
- **Push helpers (`lib/staff/push.ts`):** `sendPushToRestaurant`,
  `sendPushToUser`, and `sendPushForSession` now accept either a static
  `PushPayload` or a `(locale: string | null) => PushPayload` factory.
  `sendToSubs` enriches every subscription with its stored locale via a
  tolerant second SELECT (degrades to legacy RO if the column doesn't
  exist yet), then resolves the factory once per locale and caches the
  serialised body. The three caller sites — `lib/orders/place.ts`,
  `lib/orders/kitchen-actions.ts`, `lib/staff/actions.ts::requestCheck`
  — were rewritten as factories that read `staffTranslator(locale)`.
- **Prep boards:** `app/dashboard/kitchen/page.tsx` and
  `app/dashboard/bar/page.tsx` resolve the staff locale, forward it to
  `listKitchenTickets(restaurantId, station, locale?)`, and render a
  light-tone `StaffLanguageToggle` directly inside the prep header so
  cooks / bartenders flip RO ⇄ EN without detouring through the floor.
  `lib/orders/kitchen.ts` now also pulls `item_id` for every line and,
  when EN is active, overlays `items.name_en` onto each
  `KitchenTicketLine.nameEn`.
- **Option-label EN overlay:** `lib/orders/place.ts` now persists
  `group_id` + `choice_id` inside `options_snapshot` alongside the
  canonical RO labels. The new shared helper
  `lib/staff/option-en-overlay.ts` exposes `loadOptionEnOverlay()` —
  two flat `IN (…)` selects against `item_options` /
  `item_option_choices` — that `lib/orders/kitchen.ts`,
  `lib/staff/notifications.ts`, and `lib/orders/session-bill.ts` call
  once per batch to translate option group names AND choice labels
  ("Mărime: Simplu" → "Size: Single"). Orders placed before this change
  have no IDs in their snapshot and keep their RO labels — the helper
  falls through silently when an ID is missing.
- **StaffLanguageToggle:** gained a `tone="dark" | "light"` prop so the
  same component renders on the dark floor header AND on the parchment
  KDS pages.

### Follow-up done criteria
- `/dashboard/kitchen` and `/dashboard/bar` carry an RO/EN chip in
  their header. Flipping translates the eyebrow, station label,
  "%n active orders" counter, empty-state hint, "Note:" prefix, item
  count footer, GATA button, "Sending…" busy label, and the
  "no bartender" banner on the bar page.
- New orders placed by a diner who has at least one option configured
  render the option group + choice label in EN under the product name
  on every staff surface (kitchen ticket, bar ticket, floor "View
  order" panel, action-sheet bill panel, diner "My bill" sheet).
- Push notifications received by a chelner with `locale = 'en-US'` on
  their `push_subscriptions` row arrive in English — "Table T1
  requesting bill", "Table T1 · New order", "Table T1 · Bar READY".
- Item / option translations missing or empty fall back to RO without
  breaking the layout.
- `npx supabase migration list` shows 0036 in sync remote.
- `npm run build` clean.

### Follow-up files touched
- **New:** `supabase/migrations/0036_push_subscription_locale.sql`,
  `lib/staff/option-en-overlay.ts`.
- **Edited:** `app/dashboard/kitchen/page.tsx`,
  `app/dashboard/bar/page.tsx`, `components/staff/KitchenLive.tsx`,
  `components/staff/StaffLanguageToggle.tsx`,
  `lib/orders/kitchen.ts`, `lib/orders/place.ts`,
  `lib/orders/kitchen-actions.ts`, `lib/orders/session-bill.ts`,
  `lib/staff/i18n.ts`, `lib/staff/actions.ts`, `lib/staff/push.ts`,
  `lib/staff/notifications.ts`, `lib/database.types.ts`.

