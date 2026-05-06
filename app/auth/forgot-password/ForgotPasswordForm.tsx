"use client";

import { useFormState } from "react-dom";

import {
  FormError,
  FormField,
  FormSuccess,
} from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/auth/SubmitButton";

import { requestPasswordReset, type ForgotState } from "./actions";

const initialState: ForgotState = { status: "idle" };

export function ForgotPasswordForm() {
  const [state, formAction] = useFormState(requestPasswordReset, initialState);

  if (state.status === "sent") {
    return (
      <FormSuccess>
        If an account exists for <strong>{state.email}</strong>, we sent a
        password reset link. Check your inbox.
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
      <SubmitButton pendingLabel="Sending link…">Email me a link</SubmitButton>
    </form>
  );
}
