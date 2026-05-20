// Add/edit menu item form. Server component — the only client-side bit is
// the eventual delete button on edit pages. HTML5 validation handles the
// happy path; server-side action re-validates everything.

import type { MenuItemRow } from "@/lib/dashboard/menu";

const ALLERGEN_OPTIONS: { value: string; label: string }[] = [
  { value: "gluten", label: "Gluten" },
  { value: "dairy", label: "Lactate" },
  { value: "eggs", label: "Ouă" },
  { value: "nuts", label: "Fructe oleaginoase" },
  { value: "peanuts", label: "Arahide" },
  { value: "soy", label: "Soia" },
  { value: "fish", label: "Pește" },
  { value: "shellfish", label: "Crustacee" },
  { value: "sesame", label: "Susan" },
  { value: "mustard", label: "Muștar" },
  { value: "celery", label: "Țelină" },
  { value: "sulphites", label: "Sulfiți" },
  { value: "lupin", label: "Lupin" },
  { value: "molluscs", label: "Moluște" },
];

type Props = {
  mode: "create" | "edit";
  categories: { id: string; name: string }[];
  action: (formData: FormData) => Promise<void>;
  item?: MenuItemRow;
};

function baniToLei(b: number | null | undefined): string {
  if (b == null) return "";
  return (b / 100).toFixed(2);
}

export function MenuItemForm({ mode, categories, action, item }: Props) {
  const allergenSet = new Set(item?.allergens ?? []);

  // categories.length === 0 is unreachable: /dashboard/menu/new redirects
  // back to /dashboard/menu when none exist, and edit mode requires an
  // item which can't exist without its parent category (FK).

  return (
    <form action={action} className="flex flex-col gap-6 max-w-text">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}

      <Section title="Detalii produs">
        <Field label="Nume" required>
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={item?.name ?? ""}
            placeholder="ex. Pizza Margherita"
            className={inputCls}
          />
        </Field>

        <Field
          label="Name (English)"
          hint="Opțional — afișat când clientul comută meniul pe EN. Gol = se afișează numele în română."
        >
          <input
            name="name_en"
            maxLength={120}
            defaultValue={item?.nameEn ?? ""}
            placeholder="e.g. Margherita Pizza"
            className={inputCls}
          />
        </Field>

        <Field label="Categoria" required>
          <select
            name="category_id"
            required
            defaultValue={item?.categoryId ?? categories[0]?.id}
            className={inputCls}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Descriere">
          <textarea
            name="description"
            rows={3}
            maxLength={2000}
            defaultValue={item?.description ?? ""}
            placeholder="Descriere scurtă vizibilă în meniul clienților."
            className={`${textareaCls} resize-y`}
          />
        </Field>

        <Field
          label="Description (English)"
          hint="Opțional — afișat la EN. Gol = se afișează descrierea în română."
        >
          <textarea
            name="description_en"
            rows={3}
            maxLength={2000}
            defaultValue={item?.descriptionEn ?? ""}
            placeholder="Short description shown to diners in English."
            className={`${textareaCls} resize-y`}
          />
        </Field>

        <Field label="Etichetă (opțional)" hint="ex. „Vegan”, „Picant”, „Nou”">
          <input
            name="tag"
            maxLength={40}
            defaultValue={item?.tag ?? ""}
            placeholder="opțional"
            className={inputCls}
          />
        </Field>

        <Field
          label="Tag (English)"
          hint="Opțional — afișat când clientul comută meniul pe EN. Gol = se afișează eticheta în română."
        >
          <input
            name="tag_en"
            maxLength={40}
            defaultValue={item?.tagEn ?? ""}
            placeholder={'e.g. "Vegan", "Spicy", "New"'}
            className={inputCls}
          />
        </Field>
      </Section>

      <Section title="Preț și profit">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Preț de vânzare (lei)" required>
            <input
              type="number"
              name="price_lei"
              required
              min="0"
              step="0.01"
              defaultValue={baniToLei(item?.priceBani ?? 0)}
              className={inputCls}
              inputMode="decimal"
            />
          </Field>
          <Field
            label="Cost intern (lei)"
            hint="opțional — folosit pentru calculul profitului"
          >
            <input
              type="number"
              name="cost_lei"
              min="0"
              step="0.01"
              defaultValue={baniToLei(item?.costBani)}
              className={inputCls}
              inputMode="decimal"
            />
          </Field>
        </div>
      </Section>

      <Section title="Pregătire și disponibilitate">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Stație">
            <select
              name="station"
              defaultValue={item?.station ?? "kitchen"}
              className={inputCls}
            >
              <option value="kitchen">Bucătărie</option>
              <option value="bar">Bar</option>
            </select>
          </Field>

          <Field label="Stare">
            <label className="flex items-center gap-3 h-11 px-3 border border-hairline rounded-sm cursor-pointer hover:bg-pearl">
              <input
                type="checkbox"
                name="is_available"
                defaultChecked={item?.isAvailable ?? true}
                className="size-4 accent-action"
              />
              <span className="text-body">Activ în meniul clienților</span>
            </label>
          </Field>
        </div>
      </Section>

      <Section title="Porție (opțional, doar unul)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Gramaj (g)" hint="ex. 220">
            <input
              type="number"
              name="weight_grams"
              min="1"
              max="100000"
              step="1"
              defaultValue={item?.weightGrams ?? ""}
              className={inputCls}
              inputMode="numeric"
            />
          </Field>
          <Field label="Volum (ml)" hint="ex. 250">
            <input
              type="number"
              name="volume_ml"
              min="1"
              max="50000"
              step="1"
              defaultValue={item?.volumeMl ?? ""}
              className={inputCls}
              inputMode="numeric"
            />
          </Field>
        </div>
      </Section>

      <Section title="Alergeni">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ALLERGEN_OPTIONS.map((a) => (
            <label
              key={a.value}
              className="flex items-center gap-2 text-caption text-ink-80 px-3 py-2 border border-hairline rounded-sm cursor-pointer hover:bg-pearl"
            >
              <input
                type="checkbox"
                name="allergens"
                value={a.value}
                defaultChecked={allergenSet.has(a.value)}
                className="size-4 accent-action"
              />
              {a.label}
            </label>
          ))}
        </div>
      </Section>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          className="bg-ink text-white text-caption font-medium px-5 h-11 rounded-pill hover:bg-ink/90"
        >
          {mode === "create" ? "Adaugă produsul" : "Salvează modificările"}
        </button>
        <a
          href="/dashboard/menu"
          className="text-caption text-ink-80 hover:text-ink underline-offset-4 hover:underline"
        >
          Renunță
        </a>
      </div>
    </form>
  );
}

const inputCls =
  "w-full h-11 px-3 bg-canvas border border-hairline rounded-sm text-body placeholder:text-ink-muted focus:outline-none focus:border-action";

// Separate from inputCls because the h-11 single-line height squashes
// the first line of a multi-line textarea against the top edge. Use
// vertical padding instead and let `rows` drive height.
const textareaCls =
  "w-full px-3 py-2.5 bg-canvas border border-hairline rounded-sm text-body leading-relaxed placeholder:text-ink-muted focus:outline-none focus:border-action";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-tagline font-display font-semibold">{title}</h3>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption text-ink-80">
        {label}
        {required ? <span className="text-action ml-1">*</span> : null}
        {hint ? (
          <span className="text-fine text-ink-muted ml-2">{hint}</span>
        ) : null}
      </span>
      {children}
    </label>
  );
}
