"use client";

import { signOut } from "@/lib/auth/actions";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="text-caption text-white/85 hover:text-white"
      >
        Sign out
      </button>
    </form>
  );
}
