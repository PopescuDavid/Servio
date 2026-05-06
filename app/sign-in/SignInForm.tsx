"use client";

import { useFormState } from "react-dom";

import { FormError, FormField } from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/auth/SubmitButton";

import { signIn, type SignInState } from "./actions";

const initialState: SignInState = {};

export function SignInForm({ next }: { next?: string }) {
  const [state, formAction] = useFormState(signIn, initialState);

  return (
    <form action={formAction} noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <FormError>{state.error}</FormError>
      <FormField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        minLength={8}
      />
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
