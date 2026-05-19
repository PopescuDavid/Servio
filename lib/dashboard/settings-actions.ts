"use server";

// Owner-only mutations for restaurant-level settings.
//
// Each action:
//   1. Resolves the active membership server-side (cookie, never the form).
//   2. Asserts the role is owner — manager and below cannot change
//      restaurant-wide configuration.
//   3. Writes via the authenticated Supabase client. RLS re-enforces
//      tenant isolation on top of our role check (defense in depth).
//   4. Revalidates the surfaces that read the flag.
//
// Currently exposes:
//   - setHasBarStaff          (operations toggle)
//   - uploadRestaurantLogo    (per-restaurant brand logo)
//   - clearRestaurantLogo
//
// The same module is the natural home for future restaurant-settings
// actions (currency, locale, taxes, etc.) when we expose those in the
// dashboard.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";

async function requireOwner() {
  const active = await getActiveMembership();
  if (!active) redirect("/dashboard/no-access");
  if (active.role !== "owner") redirect("/dashboard");
  return active;
}

export async function setHasBarStaff(formData: FormData) {
  const active = await requireOwner();
  const supabase = createClient();

  // Hidden input posts the desired new state — read-modify-write avoided.
  const next = formData.get("next") === "true";

  const { error } = await supabase
    .from("restaurants")
    .update({ has_bar_staff: next })
    .eq("id", active.restaurant_id);
  if (error) throw error;

  // Settings page is where the toggle lives; floor + bar pages read the
  // flag and adjust their workflow (waiter-handles-bar vs dedicated bar).
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/floor");
  revalidatePath("/dashboard/bar");
}

// ---------- restaurant logo --------------------------------------------------

// Re-use the menu-images bucket: its storage RLS already gates writes by
// the first folder segment being a restaurant the caller is
// owner/manager of (migration 0009), so a logo path of
// `<restaurant_id>/logo-<random>.<ext>` slots in without any new
// storage policy. Keeps the ops surface small — one bucket, one size
// cap, one set of grants to reason about.
const MENU_IMAGES_BUCKET = "menu-images";
const MAX_LOGO_BYTES = 5 * 1024 * 1024; // 5 MiB — matches the bucket cap.
const ALLOWED_LOGO_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function randomSuffix(): string {
  // 12 hex chars — collision-free for object-name uniqueness within a
  // single restaurant folder; we also include the restaurant_id in the
  // path so the global keyspace is even safer.
  return Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Recover the storage object path from a public URL — same helper as
// uploadItemImage uses. Returns null if the URL doesn't point at our
// bucket (e.g., a logo someone hot-linked from another CDN before).
function objectPathFromPublicUrl(url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${MENU_IMAGES_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

export type UploadLogoResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export async function uploadRestaurantLogo(
  formData: FormData
): Promise<UploadLogoResult> {
  const active = await requireOwner();
  const supabase = createClient();

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Selectează un fișier." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { ok: false, error: "Logo-ul depășește 5 MB." };
  }
  const mime = file.type;
  if (!ALLOWED_LOGO_MIME.has(mime)) {
    return { ok: false, error: "Format acceptat: JPG, PNG sau WEBP." };
  }

  // Snapshot the current logo BEFORE the upload so we can clean it up
  // after the row update lands. We don't delete preemptively — if the
  // upload or row update fails, we'd be left with no logo AND no file.
  const { data: rest, error: restErr } = await supabase
    .from("restaurants")
    .select("logo_url")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  if (restErr) {
    return { ok: false, error: "Eroare la citirea restaurantului." };
  }
  const previousUrl = rest?.logo_url ?? null;

  const ext = MIME_TO_EXT[mime];
  const objectPath = `${active.restaurant_id}/logo-${randomSuffix()}.${ext}`;

  const buffer = new Uint8Array(await file.arrayBuffer());
  const { error: upErr } = await supabase
    .storage
    .from(MENU_IMAGES_BUCKET)
    .upload(objectPath, buffer, {
      contentType: mime,
      // 24 h cache. Logos change a few times a year at most; a longer
      // TTL lets the browser + CDN keep the file warm and avoid the
      // Supabase Storage roundtrip on every page load.
      cacheControl: "86400",
      upsert: false,
    });
  if (upErr) {
    return { ok: false, error: "Upload eșuat. Reîncearcă." };
  }

  const { data: publicData } = supabase
    .storage
    .from(MENU_IMAGES_BUCKET)
    .getPublicUrl(objectPath);
  const publicUrl = publicData.publicUrl;

  const { error: updErr } = await supabase
    .from("restaurants")
    .update({ logo_url: publicUrl })
    .eq("id", active.restaurant_id);
  if (updErr) {
    // Best-effort cleanup of the just-uploaded object so we don't leave
    // an orphan blob on a row update that failed. The OLD logo stays
    // intact because we never touched it yet.
    await supabase.storage.from(MENU_IMAGES_BUCKET).remove([objectPath]);
    return { ok: false, error: "Salvarea a eșuat. Reîncearcă." };
  }

  // Best-effort delete of the previous logo. Failure is logged but
  // doesn't block the response — the new logo is already wired up.
  const priorPath = objectPathFromPublicUrl(previousUrl);
  if (priorPath && priorPath !== objectPath) {
    const { error: delErr } = await supabase
      .storage
      .from(MENU_IMAGES_BUCKET)
      .remove([priorPath]);
    if (delErr) {
      // eslint-disable-next-line no-console
      console.warn("[uploadRestaurantLogo] failed to delete prior logo", priorPath, delErr);
    }
  }

  // Surfaces that consume the logo: settings page (preview), every
  // dashboard page (top-bar avatar), and the diner menu header. The
  // diner page resolves the logo via `public_restaurants` and its
  // own menu_version trigger fires on category/item changes, not on
  // restaurant updates, so we revalidate the diner path explicitly.
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/floor");
  revalidatePath("/r", "layout");

  return { ok: true, url: publicUrl };
}

export type ClearLogoResult =
  | { ok: true }
  | { ok: false; error: string };

export async function clearRestaurantLogo(): Promise<ClearLogoResult> {
  const active = await requireOwner();
  const supabase = createClient();

  const { data: rest, error: restErr } = await supabase
    .from("restaurants")
    .select("logo_url")
    .eq("id", active.restaurant_id)
    .maybeSingle();
  if (restErr) {
    return { ok: false, error: "Eroare la citirea restaurantului." };
  }
  const previousUrl = rest?.logo_url ?? null;

  // Null the column first; if the row update fails we don't want to
  // have already deleted the file (the URL would 404 instead of just
  // falling back to the brand-mark letter).
  const { error: updErr } = await supabase
    .from("restaurants")
    .update({ logo_url: null })
    .eq("id", active.restaurant_id);
  if (updErr) {
    return { ok: false, error: "Eroare la salvare." };
  }

  const priorPath = objectPathFromPublicUrl(previousUrl);
  if (priorPath) {
    const { error: delErr } = await supabase
      .storage
      .from(MENU_IMAGES_BUCKET)
      .remove([priorPath]);
    if (delErr) {
      // eslint-disable-next-line no-console
      console.warn("[clearRestaurantLogo] failed to delete object", priorPath, delErr);
    }
  }

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/floor");
  revalidatePath("/r", "layout");

  return { ok: true };
}
