"use client";

import { useFormState } from "react-dom";

import {
  FormError,
  FormField,
  FormSuccess,
} from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/auth/SubmitButton";

import { signUp, type SignUpState } from "./actions";

const initialState: SignUpState = { status: "idle" };

export function SignUpForm() {
  const [state, formAction] = useFormState(signUp, initialState);

  if (state.status === "sent") {
    return (
      <FormSuccess>
        We sent a confirmation link to <strong>{state.email}</strong>. Click the
        link to finish signing up. Check spam if you don&apos;t see it within a
        minute.
      </FormSuccess>
    );
  }

  return (
    <form action={formAction} noValidate>
      <FormError>{state.status === "error" ? state.error : null}</FormError>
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
        autoComplete="new-password"
        minLength={8}
      />
      <FormField
        label="Confirm password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      <SubmitButton pendingLabel="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
