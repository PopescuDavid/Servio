"use client";

// Single-purpose client component just for the JS confirm() prompt.
// The actual delete is a server action submitted by the wrapping form.

import { deleteItem } from "@/lib/dashboard/actions";

export function DeleteItemButton({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteItem}
      onSubmit={(e) => {
        if (
          !window.confirm(
            `Sigur ștergi produsul "${name}"? Istoricul comenzilor rămâne, dar produsul va dispărea din meniu.`
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        className="text-caption text-[#b8331d] hover:underline"
      >
        Șterge produsul
      </button>
    </form>
  );
}
