# CLAUDE.md

## Project

Build a multi-tenant smart restaurant ordering system.

Diners scan a table QR code, browse the restaurant menu, order, pay from their phone, and track order status. Paid orders go to the correct preparation station, such as kitchen or bar. Restaurant staff manage menus, tables, branding, sessions, orders, and basic analytics from a dashboard.

This is not a basic QR menu. Every feature must support at least one of these goals:

- Increase restaurant revenue
- Reduce order mistakes
- Speed up ordering/payment
- Reduce staff workload
- Improve diner trust and convenience
- Improve restaurant operational control
- Prevent fake, unpaid, or cross-tenant orders

If a feature does not support one of these goals, do not build it yet.

---

## Required Workflow

Before coding, always read:

- `CLAUDE.md`
- `project_specs.md`

If `project_specs.md` does not exist, create it first.

Before implementing any feature, update `project_specs.md` with:

- Feature goal
- User role affected
- Pages/routes affected
- Data model changes
- API/server actions needed
- Supabase/RLS impact
- Stripe/payment impact, if any
- Security rules
- Edge cases
- Done criteria

Show `project_specs.md` and wait for approval before writing implementation code.

Do not skip this.

---

## Database Migrations

When you create a new file in `supabase/migrations/`, you are responsible for
applying it to the remote Supabase project before saying the task is done.
Code that depends on a column / trigger / function that exists only locally
will deploy green but crash at runtime — the user has felt this enough times.

Workflow for any migration you author:

1. Write the SQL file under `supabase/migrations/NNNN_<name>.sql` using the
   next sequential prefix (check `git ls-files supabase/migrations | tail -3`
   to find the last one).
2. Run `npx supabase migration list` to confirm the new file shows up as
   `local=NNNN remote=<blank>`.
3. Run `npx supabase db push` to apply it to the linked project.
4. Run `npx supabase migration list` again to confirm `local=NNNN remote=NNNN`.
5. If `db push` errors, surface the full error and stop — never edit a
   pushed migration file. Author a new sequential migration that forward-fixes
   the issue instead.

Update `lib/database.types.ts` to match any schema change in the same commit.
Either run typegen (`npx supabase gen types typescript --linked > lib/database.types.ts`)
or hand-edit the affected Row/Insert/Update blocks — but the file must reflect
what's in the DB by the end of the commit.

Do not ask the user to run migrations themselves — that's a step they
shouldn't have to babysit.

---

## Response Format

For every task, respond with:

- **What I changed**
- **Why it matters**
- **How to test it**
- **Next step**
- **Errors**, only if something failed

Be concise. Do not ramble.

Explain external setup steps clearly when Supabase, Stripe, Vercel, or environment variables are involved.

Never print or expose secret keys.

---

## Tech Stack

- TypeScript
- Next.js App Router
- Supabase Postgres
- Supabase Auth
- Supabase Storage
- Supabase Realtime
- Stripe
- Vercel
- Tailwind CSS

Required packages:

- `@supabase/supabase-js`
- `@supabase/ssr`
- `stripe`
- `@stripe/stripe-js`

---

# Secrets & Safety

- Never put API keys or passwords directly in the code
- Never commit `.env.local` to GitHub
- Never expose Supabase `service_role` key in frontend code
- Never expose Stripe secret key in frontend code
- Ask before deleting or renaming any important files

# Testing

Before marking any task as done:

- Run `npm run build` and fix any TypeScript or build errors
- Start the dev server with `npm run dev` and check for runtime errors in the console
- Manually verify the feature works end-to-end in the browser
- Check that existing features weren't broken by the change

When building a new page or API route:

- Test the happy path (everything works as expected)
- Test the error path (what happens if something goes wrong)
- Check that auth is working — logged-in vs logged-out behaviour
- Confirm Supabase RLS is scoping data correctly per restaurant
- For diner flows: test with an active session and with an expired/closed session

Never say "done" if:

- The build is failing
- There are console errors
- The feature hasn't been tested in the browser

---

## App Areas

### Diner app

Route:

- `/r/[slug]/table/[tableCode]`

Rules:

- Public, no login
- Mobile-first
- Restaurant-themed
- Shows menu, cart, checkout, payment result, and order status
- Must never expose private restaurant data
- Must never trust browser cart data

### Dashboard

Route:

- `/dashboard`

Rules:

- Authenticated
- Role-based
- Restaurant-scoped
- Used for menu, tables, sessions, branding, orders, payments, and analytics

### Kitchen Display System

Route:

- `/dashboard/kitchen`

Rules:

- Authenticated
- Tablet-friendly
- Shows paid orders only
- Uses Supabase Realtime
- Supports station filtering: `kitchen`, `bar`

---

## Multi-Tenant Rules

This is one SaaS app serving many restaurants.

- One codebase
- One deployment
- One Supabase project
- Every restaurant is a tenant
- Restaurant is resolved by slug in diner routes
- Tenant-owned tables must include `restaurant_id`
- Every query must be scoped by `restaurant_id`
- Supabase RLS must enforce tenant isolation
- Never create separate apps, folders, or deployments per restaurant

The restaurant slug and QR code are public. They are not security mechanisms.

The active table session is the security mechanism.

---

## User Roles

Use role-based access.

Supported roles:

- `owner`
- `manager`
- `waiter`
- `kitchen`
- `bar`

Role rules:

- Owner can manage everything in their restaurant
- Manager can manage operations, menu, sessions, and orders
- Waiter can manage table sessions and mark orders served
- Kitchen can view/update kitchen orders only
- Bar can view/update bar orders only

Use a `restaurant_members` table to connect users to restaurants and roles.

Never allow cross-restaurant access.

---

## Core Business Rules

### Table sessions

A table session represents guests currently using a table.

Orders must link to `table_session_id`, not directly to a table.

Supported statuses:

- `active`
- `closed`
- `expired`
- `abandoned`

Rules:

- No active session = no new order
- Sessions expire automatically
- Default expiry is 3 hours
- Closing a session blocks new orders but keeps history
- Existing paid orders must not be deleted or lost
- Support both modes:
  - `auto_open_on_scan`
  - `staff_open_required`

### QR codes

QR codes identify restaurant and table only.

QR route format:

```txt
/r/[slug]/table/[tableCode]
```
