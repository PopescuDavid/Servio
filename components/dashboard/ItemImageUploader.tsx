// Owner-facing image manager for a single menu item. Renders a preview of
// the current image (if any), an upload form bound to `uploadItemImage`,
// and — when an image exists — a "Remove" form bound to `clearItemImage`.
//
// All file validation lives server-side; the input's `accept` attribute is
// a UX hint, not a security boundary.

import { Trash2 } from "lucide-react";

import { clearItemImage, uploadItemImage } from "@/lib/dashboard/actions";

type Props = {
  itemId: string;
  itemName: string;
  imageUrl: string | null;
};

export function ItemImageUploader({ itemId, itemName, imageUrl }: Props) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <div className="w-32 h-32 rounded-md overflow-hidden bg-parchment border border-hairline shrink-0">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={itemName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-caption text-ink-muted">
              Fără imagine
            </div>
          )}
        </div>

        <div className="flex-1 flex flex-col gap-3">
          <form
            action={uploadItemImage}
            encType="multipart/form-data"
            className="flex flex-col gap-2"
          >
            <input type="hidden" name="id" value={itemId} />
            <label className="text-caption text-ink-80">
              {imageUrl ? "Înlocuiește imaginea" : "Adaugă imagine"}
              <span className="text-fine text-ink-muted ml-2">
                JPG, PNG sau WEBP, max 5 MB
              </span>
            </label>
            <input
              type="file"
              name="image"
              accept="image/jpeg,image/png,image/webp"
              required
              className="text-caption file:mr-3 file:rounded-pill file:border-0 file:bg-ink file:text-white file:px-4 file:py-2 file:text-caption file:font-medium hover:file:bg-ink/90 file:cursor-pointer"
            />
            <button
              type="submit"
              className="self-start bg-action text-white text-caption font-medium px-4 h-10 rounded-pill hover:bg-action/90"
            >
              Încarcă imagine
            </button>
          </form>

          {imageUrl ? (
            <form action={clearItemImage}>
              <input type="hidden" name="id" value={itemId} />
              <button
                type="submit"
                className="self-start inline-flex items-center gap-2 h-10 px-4 rounded-pill border border-[#b8331d]/30 bg-[#b8331d]/5 text-[#b8331d] text-caption font-medium hover:bg-[#b8331d]/10 hover:border-[#b8331d]/50 active:scale-[0.97] transition-colors"
              >
                <Trash2 size={16} strokeWidth={2} />
                Șterge imaginea curentă
              </button>
            </form>
          ) : null}
        </div>
      </div>
    </section>
  );
}
