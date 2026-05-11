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
        className={`text-fine px-2.5 py-1 rounded-pill border transition-colors ${
          isAvailable
            ? "bg-action/10 text-action border-action/20 hover:bg-action/15"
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
