-- ============================================================
-- 0009_menu_images_storage.sql
--
-- Per-item image upload bucket.
--
-- Layout convention: every object name starts with the restaurant_id,
-- followed by the item_id and a random suffix:
--   menu-images/<restaurant_id>/<item_id>/<random>.<ext>
--
-- The first folder segment IS the tenancy boundary; storage RLS uses
-- `(storage.foldername(name))[1]` to enforce that the caller has an
-- owner/manager role in that restaurant.
--
-- Bucket is public so diners can render `<img src=…>` without signed URLs
-- — images on the menu are public information.
-- ============================================================

-- ------------------------------------------------------------
-- Bucket (idempotent upsert).
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  5242880,                                                 -- 5 MiB cap
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ------------------------------------------------------------
-- RLS policies on storage.objects, scoped to this bucket only.
-- Drop-and-recreate so reruns are safe.
-- ------------------------------------------------------------
drop policy if exists menu_images_select_public         on storage.objects;
drop policy if exists menu_images_insert_writer         on storage.objects;
drop policy if exists menu_images_update_writer         on storage.objects;
drop policy if exists menu_images_delete_writer         on storage.objects;

-- SELECT: anyone, including anon. Bucket is public.
create policy menu_images_select_public
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'menu-images');

-- INSERT: authenticated users where the first path segment matches a
-- restaurant they own/manage.
create policy menu_images_insert_writer
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and app.has_any_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner','manager']::public.member_role[]
    )
  );

-- UPDATE: same gate. (Renames / metadata changes.)
create policy menu_images_update_writer
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and app.has_any_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner','manager']::public.member_role[]
    )
  )
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and app.has_any_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner','manager']::public.member_role[]
    )
  );

-- DELETE: same gate.
create policy menu_images_delete_writer
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and app.has_any_role(
      ((storage.foldername(name))[1])::uuid,
      array['owner','manager']::public.member_role[]
    )
  );
