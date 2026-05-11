"use client";

import { useFormState, useFormStatus } from "react-dom";

import { staffSignIn, type StaffSignInState } from "./actions";

const initialState: StaffSignInState = {};

export function StaffSignInForm({ next }: { next?: string }) {
  const [state, formAction] = useFormState(staffSignIn, initialState);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {state.error ? (
        <p
          role="alert"
          className="text-caption text-[#ff8a72] bg-[#3a1a14] border border-[#b8331d]/50 rounded-sm px-3 py-2"
        >
          {state.error}
        </p>
      ) : null}

      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="prenume@restaurant.ro"
      />
      <Field
        label="Parolă"
        name="password"
        type="password"
        autoComplete="current-password"
        minLength={8}
      />

      <SubmitButton />
    </form>
  );
}

function Field({
  label,
  name,
  type,
  autoComplete,
  placeholder,
  minLength,
}: {
  label: string;
  name: string;
  type: "email" | "password" | "text";
  autoComplete?: string;
  placeholder?: string;
  minLength?: number;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption text-white/70 font-medium">{label}</span>
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        minLength={minLength}
        // Large touch target — staff are on phones at arm's length.
        className="h-12 px-4 rounded-sm bg-white/[0.06] border border-white/15 text-body text-white placeholder:text-white/30 focus:outline-none focus:border-action-on-dark focus:ring-2 focus:ring-action-on-dark/30"
      />
    </label>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="mt-2 h-12 w-full rounded-pill bg-white text-ink text-body font-semibold disabled:opacity-60"
    >
      {pending ? "Se autentifică…" : "Intră în tură"}
    </button>
  );
}
