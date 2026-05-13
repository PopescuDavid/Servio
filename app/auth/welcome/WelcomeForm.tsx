"use client";

import { useFormState } from "react-dom";

import { FormError, FormField } from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/auth/SubmitButton";
import type { Database } from "@/lib/database.types";

import { setupPassword, type WelcomeState } from "./actions";

type Role = Database["public"]["Enums"]["member_role"];

const initialState: WelcomeState = {};

export function WelcomeForm({ role }: { role: Role }) {
  const [state, formAction] = useFormState(setupPassword, initialState);

  return (
    <form action={formAction} noValidate>
      <FormError>{state.error}</FormError>

      <FormField
        label="Parolă"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      <FormField
        label="Confirmă parola"
        name="confirm"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />

      {/* Drives role-based redirect in the action. The action also re-reads
          role from the DB, so a tampered hidden field can't escalate the
          landing route — worst case the user lands on the wrong page and
          re-navigates. */}
      <input type="hidden" name="role" value={role} />

      <SubmitButton pendingLabel="Se setează parola…">
        Setează parola și intră
      </SubmitButton>
    </form>
  );
}
