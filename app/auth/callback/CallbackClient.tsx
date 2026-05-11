"use client";

// Parses the URL fragment that Supabase appends in implicit flow:
//   #access_token=xxx&refresh_token=xxx&expires_in=3600&token_type=bearer&type=invite
//
// Calls `supabase.auth.setSession` with the parsed pair, which writes the
// auth cookies (via `@supabase/ssr` createBrowserClient). After that the
// server-side middleware can read the cookies and the user is authenticated
// for subsequent requests.
//
// On success → navigate to `next`. On any failure → bounce to /sign-in
// with the same "expired_link" banner the server-side path uses.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/lib/supabase/browser";

type Status = "working" | "error";

export function CallbackClient({ next }: { next: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("working");

  useEffect(() => {
    const hash = window.location.hash.startsWith("#")
      ? window.location.hash.slice(1)
      : "";

    if (!hash) {
      setStatus("error");
      return;
    }

    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const errorDescription = params.get("error_description");

    if (errorDescription || !accessToken || !refreshToken) {
      setStatus("error");
      return;
    }

    let cancelled = false;
    const supabase = createClient();
    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (cancelled) return;
        if (error) {
          setStatus("error");
          return;
        }
        // Wipe the fragment so a refresh doesn't replay the (now-consumed)
        // tokens. Use replaceState so we don't push a history entry.
        try {
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search
          );
        } catch {
          // Non-critical — proceed with redirect.
        }
        router.replace(next);
      });

    return () => {
      cancelled = true;
    };
  }, [next, router]);

  return (
    <div className="min-h-screen bg-parchment flex items-center justify-center px-6">
      <div className="bg-canvas border border-hairline rounded-lg shadow-product p-8 max-w-[420px] w-full text-center">
        {status === "working" ? (
          <>
            <h2 className="text-display-md mb-2">Se finalizează…</h2>
            <p className="text-ink-muted text-body">
              Te autentificăm și te ducem mai departe.
            </p>
          </>
        ) : (
          <>
            <h2 className="text-display-md mb-2">Linkul nu mai e valid</h2>
            <p className="text-ink-80 text-body mb-6">
              Linkul de confirmare a expirat sau a fost deja folosit. Roagă
              proprietarul restaurantului să trimită o invitație nouă.
            </p>
            <Link
              href="/staff/sign-in"
              className="inline-block bg-action text-white rounded-pill px-5 py-2.5 text-body hover:bg-focus"
            >
              Către autentificare
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
