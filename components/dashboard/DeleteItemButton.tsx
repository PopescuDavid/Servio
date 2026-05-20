"use client";

// Single-purpose client component just for the JS confirm() prompt.
// The actual delete is a server action submitted by the wrapping form.

import { Trash2 } from "lucide-react";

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
        className="inline-flex items-center gap-2 h-10 px-4 rounded-pill bg-[#b8331d] text-white text-caption font-semibold hover:bg-[#a02d18] active:scale-[0.97] transition-colors"
      >
        <Trash2 size={16} strokeWidth={2} />
        Șterge produsul
      </button>
    </form>
  );
}
