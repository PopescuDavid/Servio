"use server";

// Owner/manager menu mutations.
//
// Every action:
//   1. Resolves the active membership server-side (never trusting the form).
//   2. Asserts the role is owner or manager.
//   3. Validates the input.
//   4. Issues SQL via the authenticated Supabase client — RLS re-enforces
//      everything we already checked, defense in depth.
//
// We throw on bad input / wrong role / db error. The form pages catch these
// at the Next.js error boundary. A friendlier per-field error story belongs
// in a later spec; v1 trusts HTML5 validation + server-side guards.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/lib/auth/current";
import type { Database } from "@/lib/database.types";

type StationEnum = Database["public"]["Enums"]["station"];

const WRITE_ROLES = new Set<Database["public"]["Enums"]["member_role"]>([
  "owner",
  "manager",
]);

const KNOWN_ALLERGENS = new Set([
  "gluten",
  "dairy",
  "eggs",
  "nuts",
  "peanuts",
  "soy",
  "fish",
  "shellfish",
  "sesame",
  "mustard",
  "celery",
  "sulphites",
  "lupin",
  "molluscs",
]);

async function requireWriter() {
  const active = await getActiveMembership();
  if (!active) {
    redirect("/dashboard/no-access");
  }
  if (!WRITE_ROLES.has(active.role)) {
    // Lower roles bounce home — they shouldn't have gotten here at all.
    redirect("/dashboard");
  }
  return active;
}

function parseBaniFromLei(raw: FormDataEntryValue | null): number {
  if (raw == null) return 0;
  const s = String(raw).trim().replace(",", ".");
  if (s === "") return 0;
  const lei = Number(s);
  if (!Number.isFinite(lei) || lei < 0) {
    throw new Error("Preț invalid");
  }
  return Math.round(lei * 100);
}

function parseOptionalBaniFromLei(
  raw: FormDataEntryValue | null
): number | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  return parseBaniFromLei(raw);
}

function parseOptionalPositiveInt(
  raw: FormDataEntryValue | null
): number | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || !Number.isInteger(n)) {
    throw new Error("Valoare numerică invalidă");
  }
  return n;
}

function parseAllergens(formData: FormData): string[] {
  const all = formData.getAll("allergens").map((v) => String(v));
  const filtered = all.filter((a) => KNOWN_ALLERGENS.has(a));
  return filtered;
}

function parseStation(raw: FormDataEntryValue | null): StationEnum {
  const s = String(raw ?? "kitchen");
  return s === "bar" ? "bar" : "kitchen";
}

function trimToLen(raw: FormDataEntryValue | null, max: number): string {
  return String(raw ?? "").trim().slice(0, max);
}

// EN translation fields are nullable. Empty / whitespace input
// normalises to NULL so the diner loader's RO fallback path kicks in
// instead of rendering a blank EN string as if it were intentional.
function trimOrNull(raw: FormDataEntryValue | null, max: number): string | null {
  const v = trimToLen(raw, max);
  return v.length === 0 ? null : v;
}

// ---------- create ---------------------------------------------------------

export async function createItem(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const name = trimToLen(formData.get("name"), 120);
  if (name.length === 0) throw new Error("Numele este obligatoriu");

  const categoryId = String(formData.get("category_id") ?? "");
  if (!categoryId) throw new Error("Categoria este obligatorie");

  const priceBani = parseBaniFromLei(formData.get("price_lei"));
  const costBani = parseOptionalBaniFromLei(formData.get("cost_lei"));
  const description = trimToLen(formData.get("description"), 2000);
  const nameEn = trimOrNull(formData.get("name_en"), 120);
  const descriptionEn = trimOrNull(formData.get("description_en"), 2000);
  const tagEn = trimOrNull(formData.get("tag_en"), 40);
  const tagRaw = trimToLen(formData.get("tag"), 40);
  const station = parseStation(formData.get("station"));
  const isAvailable = formData.get("is_available") === "on";
  const weightGrams = parseOptionalPositiveInt(formData.get("weight_grams"));
  const volumeMl = parseOptionalPositiveInt(formData.get("volume_ml"));
  if (weightGrams != null && volumeMl != null) {
    throw new Error("Setați doar gramaj sau doar volum, nu ambele.");
  }
  const allergens = parseAllergens(formData);

  // Verify category belongs to the active restaurant — the tenant-match
  // trigger would also catch this, but we want a clean error path.
  const { data: cat, error: catErr } = await supabase
    .from("categories")
    .select("id, restaurant_id")
    .eq("id", categoryId)
    .maybeSingle();
  if (catErr) throw catErr;
  if (!cat || cat.restaurant_id !== active.restaurant_id) {
    throw new Error("Categorie invalidă pentru acest restaurant.");
  }

  const { error } = await supabase.from("items").insert({
    restaurant_id: active.restaurant_id,
    category_id: categoryId,
    name,
    description,
    name_en: nameEn,
    description_en: descriptionEn,
    price_bani: priceBani,
    cost_bani: costBani,
    tag: tagRaw || null,
    tag_en: tagEn,
    station,
    is_available: isAvailable,
    weight_grams: weightGrams,
    volume_ml: volumeMl,
    allergens,
  });
  if (error) throw error;

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
  redirect("/dashboard/menu");
}

// ---------- update ---------------------------------------------------------

export async function updateItem(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  // Verify the item lives in the active restaurant before we touch it.
  const { data: existing, error: existErr } = await supabase
    .from("items")
    .select("id, restaurant_id")
    .eq("id", id)
    .maybeSingle();
  if (existErr) throw existErr;
  if (!existing || existing.restaurant_id !== active.restaurant_id) {
    throw new Error("Produs invalid.");
  }

  const name = trimToLen(formData.get("name"), 120);
  if (name.length === 0) throw new Error("Numele este obligatoriu");

  const categoryId = String(formData.get("category_id") ?? "");
  if (!categoryId) throw new Error("Categoria este obligatorie");

  const priceBani = parseBaniFromLei(formData.get("price_lei"));
  const costBani = parseOptionalBaniFromLei(formData.get("cost_lei"));
  const description = trimToLen(formData.get("description"), 2000);
  const nameEn = trimOrNull(formData.get("name_en"), 120);
  const descriptionEn = trimOrNull(formData.get("description_en"), 2000);
  const tagEn = trimOrNull(formData.get("tag_en"), 40);
  const tagRaw = trimToLen(formData.get("tag"), 40);
  const station = parseStation(formData.get("station"));
  const isAvailable = formData.get("is_available") === "on";
  const weightGrams = parseOptionalPositiveInt(formData.get("weight_grams"));
  const volumeMl = parseOptionalPositiveInt(formData.get("volume_ml"));
  if (weightGrams != null && volumeMl != null) {
    throw new Error("Setați doar gramaj sau doar volum, nu ambele.");
  }
  const allergens = parseAllergens(formData);

  const { data: cat, error: catErr } = await supabase
    .from("categories")
    .select("id, restaurant_id")
    .eq("id", categoryId)
    .maybeSingle();
  if (catErr) throw catErr;
  if (!cat || cat.restaurant_id !== active.restaurant_id) {
    throw new Error("Categorie invalidă pentru acest restaurant.");
  }

  const { error } = await supabase
    .from("items")
    .update({
      name,
      description,
      name_en: nameEn,
      description_en: descriptionEn,
      price_bani: priceBani,
      cost_bani: costBani,
      category_id: categoryId,
      tag: tagRaw || null,
      tag_en: tagEn,
      station,
      is_available: isAvailable,
      weight_grams: weightGrams,
      volume_ml: volumeMl,
      allergens,
    })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (error) throw error;

  revalidatePath("/dashboard/menu");
  revalidatePath(`/dashboard/menu/${id}`);
  revalidatePath("/dashboard");
  redirect("/dashboard/menu");
}

// ---------- delete ---------------------------------------------------------

export async function deleteItem(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  // Capture the image URL before delete so we can clean up the storage
  // object after the row is gone. The image is no longer referenced by any
  // row, so the orphan is pure waste (and stays publicly accessible if we
  // don't remove it).
  const { data: existing } = await supabase
    .from("items")
    .select("image_url")
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id)
    .maybeSingle();

  const { error } = await supabase
    .from("items")
    .delete()
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (error) throw error;

  const priorPath = objectPathFromPublicUrl(existing?.image_url ?? null);
  if (priorPath) {
    const { error: delErr } = await supabase
      .storage
      .from(MENU_IMAGES_BUCKET)
      .remove([priorPath]);
    if (delErr) {
      // eslint-disable-next-line no-console
      console.warn("[deleteItem] failed to delete object", priorPath, delErr);
    }
  }

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
  redirect("/dashboard/menu");
}

// ---------- image upload --------------------------------------------------

const MENU_IMAGES_BUCKET = "menu-images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB — matches the bucket cap.
const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function randomSuffix(): string {
  // 12 hex chars is plenty for object-name uniqueness; the path already
  // includes restaurant_id + item_id which are UUIDs.
  return Array.from(crypto.getRandomValues(new Uint8Array(6)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Extract the storage object path from a public URL. Returns null when the
// URL doesn't point at our bucket (e.g. an externally-hosted image left
// over from seed data).
function objectPathFromPublicUrl(url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${MENU_IMAGES_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

export async function uploadItemImage(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Selectează un fișier.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Imaginea depășește 5 MB.");
  }
  const mime = file.type;
  if (!ALLOWED_IMAGE_MIME.has(mime)) {
    throw new Error("Format acceptat: JPG, PNG sau WEBP.");
  }

  // Confirm the item belongs to the active restaurant; capture prior image.
  const { data: existing, error: existErr } = await supabase
    .from("items")
    .select("id, restaurant_id, image_url")
    .eq("id", id)
    .maybeSingle();
  if (existErr) throw existErr;
  if (!existing || existing.restaurant_id !== active.restaurant_id) {
    throw new Error("Produs invalid.");
  }

  const ext = MIME_TO_EXT[mime];
  const objectPath = `${active.restaurant_id}/${id}/${randomSuffix()}.${ext}`;

  const buffer = new Uint8Array(await file.arrayBuffer());
  const { error: upErr } = await supabase
    .storage
    .from(MENU_IMAGES_BUCKET)
    .upload(objectPath, buffer, {
      contentType: mime,
      cacheControl: "3600",
      upsert: false,
    });
  if (upErr) throw upErr;

  const { data: publicData } = supabase
    .storage
    .from(MENU_IMAGES_BUCKET)
    .getPublicUrl(objectPath);
  const publicUrl = publicData.publicUrl;

  const { error: updErr } = await supabase
    .from("items")
    .update({ image_url: publicUrl })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (updErr) {
    // Best-effort cleanup of the just-uploaded object; the row still points
    // to the old image and a stale orphan blob is preferable to a broken row.
    await supabase.storage.from(MENU_IMAGES_BUCKET).remove([objectPath]);
    throw updErr;
  }

  // Best-effort delete the previous image. Failure is logged but doesn't
  // block the save — the new image is already wired up.
  const priorPath = objectPathFromPublicUrl(existing.image_url);
  if (priorPath && priorPath !== objectPath) {
    const { error: delErr } = await supabase
      .storage
      .from(MENU_IMAGES_BUCKET)
      .remove([priorPath]);
    if (delErr) {
      // eslint-disable-next-line no-console
      console.warn("[uploadItemImage] failed to delete prior object", priorPath, delErr);
    }
  }

  revalidatePath("/dashboard/menu");
  revalidatePath(`/dashboard/menu/${id}`);
}

export async function clearItemImage(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");

  const { data: existing, error: existErr } = await supabase
    .from("items")
    .select("id, restaurant_id, image_url")
    .eq("id", id)
    .maybeSingle();
  if (existErr) throw existErr;
  if (!existing || existing.restaurant_id !== active.restaurant_id) {
    throw new Error("Produs invalid.");
  }

  const priorPath = objectPathFromPublicUrl(existing.image_url);
  if (priorPath) {
    const { error: delErr } = await supabase
      .storage
      .from(MENU_IMAGES_BUCKET)
      .remove([priorPath]);
    if (delErr) {
      // eslint-disable-next-line no-console
      console.warn("[clearItemImage] failed to delete object", priorPath, delErr);
    }
  }

  const { error: updErr } = await supabase
    .from("items")
    .update({ image_url: null })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (updErr) throw updErr;

  revalidatePath("/dashboard/menu");
  revalidatePath(`/dashboard/menu/${id}`);
}

// ---------- toggle availability -------------------------------------------

export async function toggleItemAvailability(formData: FormData) {
  const active = await requireWriter();
  const supabase = createClient();

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("ID lipsă");
  // Form posts the desired new state so we don't have to read-modify-write.
  const next = formData.get("next") === "true";

  const { error } = await supabase
    .from("items")
    .update({ is_available: next })
    .eq("id", id)
    .eq("restaurant_id", active.restaurant_id);
  if (error) throw error;

  revalidatePath("/dashboard/menu");
  revalidatePath("/dashboard");
}
