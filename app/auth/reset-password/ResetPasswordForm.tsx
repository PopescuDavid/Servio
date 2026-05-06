"use client";

import { useFormState } from "react-dom";

import { FormError, FormField } from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/auth/SubmitButton";

import { updatePassword, type ResetState } from "./actions";

const initialState: ResetState = {};

export function ResetPasswordForm() {
  const [state, formAction] = useFormState(updatePassword, initialState);

  return (
    <form action={formAction} noValidate>
      <FormError>{state.error}</FormError>
      <FormField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      <FormField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      <SubmitButton pendingLabel="Updating…">Update password</SubmitButton>
    </form>
  );
}
