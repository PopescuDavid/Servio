"use client";

// Single button that walks the staff through enabling Web Push.
//
// On mount it checks: SW supported? Permission granted? Subscription
// already registered for this device? Renders one of four states:
//   * "unsupported" — browser can't do push (older Safari, etc).
//   * "denied"      — user previously blocked; can't recover from here.
//   * "ready"       — supported + permission unknown/granted, no sub yet.
//                     Tapping registers the SW and creates a subscription.
//   * "active"      — sub exists. Tiny green pill, with a hidden "disable" path.
//
// VAPID public key comes from NEXT_PUBLIC_VAPID_PUBLIC_KEY at build time.

import { useCallback, useEffect, useState } from "react";
import { BellOff, BellRing, BellPlus, ShieldAlert } from "lucide-react";

import {
  removePushSubscription,
  savePushSubscription,
} from "@/lib/staff/actions";

type State =
  | { kind: "loading" }
  | { kind: "unsupported" }
  | { kind: "denied" }
  | { kind: "ready" }
  | { kind: "active"; endpoint: string }
  | { kind: "busy" };

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function PushSetup() {
  const [state, setState] = useState<State>({ kind: "loading" });

  // Probe initial state.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setState({ kind: "unsupported" });
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState({ kind: "denied" });
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (cancelled) return;
        if (sub) {
          setState({ kind: "active", endpoint: sub.endpoint });
        } else {
          setState({ kind: "ready" });
        }
      } catch {
        if (!cancelled) setState({ kind: "ready" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    const vapidPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidPub) {
      // eslint-disable-next-line no-alert
      alert(
        "Notificările push nu sunt configurate pe server. Contactați administratorul."
      );
      return;
    }
    setState({ kind: "busy" });
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration("/sw.js")) ||
        (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;

      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setState({ kind: "denied" });
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        // Cast: `pushManager.subscribe` expects a tighter BufferSource than
        // our Uint8Array's generic ArrayBufferLike — the bytes are correct,
        // the lib.dom types are just over-strict.
        applicationServerKey: urlBase64ToUint8Array(
          vapidPub
        ) as unknown as BufferSource,
      });

      const json = sub.toJSON() as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      const endpoint = json.endpoint ?? "";
      const p256dh = json.keys?.p256dh ?? "";
      const auth = json.keys?.auth ?? "";
      if (!endpoint || !p256dh || !auth) {
        setState({ kind: "ready" });
        return;
      }
      const fd = new FormData();
      fd.append("endpoint", endpoint);
      fd.append("p256dh", p256dh);
      fd.append("auth", auth);
      fd.append("user_agent", navigator.userAgent);
      const r = await savePushSubscription(fd);
      if (!r.ok) {
        await sub.unsubscribe().catch(() => {});
        setState({ kind: "ready" });
        return;
      }
      setState({ kind: "active", endpoint });
    } catch {
      setState({ kind: "ready" });
    }
  }, []);

  const disable = useCallback(async () => {
    setState({ kind: "busy" });
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const fd = new FormData();
        fd.append("endpoint", sub.endpoint);
        await removePushSubscription(fd);
        await sub.unsubscribe().catch(() => {});
      }
      setState({ kind: "ready" });
    } catch {
      setState({ kind: "ready" });
    }
  }, []);

  if (state.kind === "loading") {
    return (
      <span className="text-fine text-white/40">verifică notificările…</span>
    );
  }

  if (state.kind === "unsupported") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-fine text-white/50"
        title="Acest browser nu suportă notificări push."
      >
        <BellOff size={14} strokeWidth={1.75} />
        push indisponibil
      </span>
    );
  }

  if (state.kind === "denied") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-fine text-[#ff8a72]"
        title="Permisiunea pentru notificări este blocată în browser."
      >
        <ShieldAlert size={14} strokeWidth={1.75} />
        notificări blocate
      </span>
    );
  }

  if (state.kind === "active") {
    return (
      <button
        type="button"
        onClick={disable}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-pill bg-action/20 text-action-on-dark text-fine hover:bg-action/30"
        title="Dezactivează notificările pe acest dispozitiv"
      >
        <BellRing size={14} strokeWidth={1.75} />
        Notificări active
      </button>
    );
  }

  if (state.kind === "busy") {
    return (
      <span className="inline-flex items-center gap-1.5 h-9 px-3 text-fine text-white/60">
        <BellPlus size={14} strokeWidth={1.75} />
        se configurează…
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={enable}
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-pill bg-white text-ink text-fine font-medium hover:bg-white/90"
    >
      <BellPlus size={14} strokeWidth={1.75} />
      Activează push
    </button>
  );
}
