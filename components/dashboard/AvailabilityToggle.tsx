// Inline form posting to toggleItemAvailability. Pure server-action;
// no client component needed. Renders as a tiny pill button so the menu
// list reads like a switchboard for the owner.

import { toggleItemAvailability } from "@/lib/dashboard/actions";

export function AvailabilityToggle({
  id,
  isAvailable,
}: {
  id: string;
  isAvailable: boolean;
}) {
  return (
    <form action={toggleItemAvailability}>
      <input type="hidden" name="id" value={id} />
      <input
        type="hidden"
        name="next"
        value={isAvailable ? "false" : "true"}
      />
      <button
        type="submit"
        className={`inline-flex items-center justify-center h-9 px-4 rounded-pill border text-caption font-semibold tracking-wide transition-colors active:scale-[0.97] ${
          isAvailable
            ? "bg-action text-white border-action hover:bg-action/90"
            : "bg-parchment text-ink-muted border-hairline hover:bg-divider"
        }`}
        aria-label={
          isAvailable
            ? "Dezactivează produsul"
            : "Reactivează produsul"
        }
      >
        {isAvailable ? "Activ" : "Inactiv"}
      </button>
    </form>
  );
}
