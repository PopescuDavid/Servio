"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type ResetState = { error?: string };

export async function updatePassword(
  _prev: ResetState,
  formData: FormData
): Promise<ResetState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }

  const supabase = createClient();

  // Reset link from the email contains a recovery code that Supabase
  // automatically exchanges for a session via the `detectSessionInUrl` flag
  // in the auth callback. By the time the user lands here, the recovery
  // session is active — `updateUser` works.
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      error:
        "Could not update your password. Your reset link may have expired — request a new one.",
    };
  }

  redirect("/dashboard");
}
