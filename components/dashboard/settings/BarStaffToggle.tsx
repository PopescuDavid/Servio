// Inline form posting to setHasBarStaff. Renders as a styled toggle row
// so the owner sees the choice + a one-line explanation of what it
// changes operationally. Pure server-action — no client JS.

import { setHasBarStaff } from "@/lib/dashboard/settings-actions";

export function BarStaffToggle({ hasBarStaff }: { hasBarStaff: boolean }) {
  return (
    <form
      action={setHasBarStaff}
      className="bg-canvas border border-hairline rounded-md p-5 flex items-start justify-between gap-4"
    >
      <div className="flex-1 min-w-0">
        <h4 className="text-body font-semibold text-ink">
          Avem barman dedicat
        </h4>
        <p className="text-caption text-ink-muted mt-1">
          {hasBarStaff
            ? "Băuturile apar pe ecranul Bar. Barmanul le pregătește și le marchează „GATA”."
            : "Băuturile apar la ospătar pe ecranul Sala. Ospătarul confirmă când le ia din frigider și când le servește."}
        </p>
      </div>

      <input
        type="hidden"
        name="next"
        value={hasBarStaff ? "false" : "true"}
      />
      <button
        type="submit"
        role="switch"
        aria-checked={hasBarStaff}
        aria-label={
          hasBarStaff ? "Dezactivează barmanul dedicat" : "Activează barmanul dedicat"
        }
        className={
          "shrink-0 relative h-7 w-12 rounded-pill transition-colors " +
          (hasBarStaff ? "bg-action" : "bg-hairline")
        }
      >
        <span
          className={
            "absolute top-0.5 left-0.5 size-6 rounded-full bg-canvas shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform " +
            (hasBarStaff ? "translate-x-5" : "translate-x-0")
          }
        />
      </button>
    </form>
  );
}
