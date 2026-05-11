"use client";

import { useFormState, useFormStatus } from "react-dom";

import { inviteMember, type InviteResult } from "@/lib/dashboard/team-actions";

const initialState: InviteResult | undefined = undefined;

export function InviteForm() {
  const [state, formAction] = useFormState(inviteMember, initialState);

  return (
    <form
      action={formAction}
      className="bg-canvas border border-hairline rounded-md p-5 flex flex-col gap-4"
    >
      <div>
        <h3 className="text-tagline font-display font-semibold">
          Invită un coleg
        </h3>
        <p className="text-fine text-ink-muted mt-0.5">
          Va primi un email cu link pentru a-și seta parola.
        </p>
      </div>

      {state ? (
        <p
          role={state.ok ? "status" : "alert"}
          className={`text-caption px-3 py-2 rounded-sm border ${
            state.ok
              ? "bg-[#e9f6ee] border-[#bfe2cb] text-[#0a6b3b]"
              : "bg-[#fef0ee] border-[#f5c4bf] text-[#b3261e]"
          }`}
        >
          {state.ok ? state.message : state.error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-3 items-end">
        <label className="flex flex-col gap-1.5">
          <span className="text-caption text-ink-80 font-medium">Email</span>
          <input
            name="email"
            type="email"
            required
            placeholder="chelner@restaurant.ro"
            className="h-11 px-3 rounded-sm border border-hairline bg-canvas text-body focus:outline-none focus:border-action"
            autoComplete="off"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-caption text-ink-80 font-medium">Rol</span>
          <select
            name="role"
            defaultValue="waiter"
            className="h-11 px-3 rounded-sm border border-hairline bg-canvas text-body focus:outline-none focus:border-action"
          >
            <option value="waiter">Chelner</option>
            <option value="manager">Manager</option>
            <option value="kitchen">Bucătărie</option>
            <option value="bar">Bar</option>
          </select>
        </label>

        <SubmitButton />
      </div>
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="h-11 px-5 rounded-pill bg-ink text-white text-caption font-medium hover:bg-ink/90 disabled:opacity-60"
    >
      {pending ? "Se trimite…" : "Trimite invitație"}
    </button>
  );
}
