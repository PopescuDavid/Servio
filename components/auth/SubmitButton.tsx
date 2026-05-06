"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  pendingLabel,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="
        h-11 w-full rounded-pill bg-action text-white text-body font-semibold
        hover:bg-focus disabled:opacity-60 disabled:cursor-not-allowed
        transition-colors
      "
    >
      {pending ? (pendingLabel ?? "Working…") : children}
    </button>
  );
}
