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

import { useCallback, useEffect, useMemo, useState } from "react";
import { BellOff, BellRing, BellPlus, ShieldAlert } from "lucide-react";

import {
  removePushSubscription,
  savePushSubscription,
} from "@/lib/staff/actions";
import { staffTranslator } from "@/lib/staff/i18n";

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

export function PushSetup({ locale }: { locale: string }) {
  const t = useMemo(() => staffTranslator(locale), [locale]);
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
      alert(t("push_not_configured"));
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
  }, [t]);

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
      <span className="text-fine text-white/40">{t("push_checking")}</span>
    );
  }

  if (state.kind === "unsupported") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-fine text-white/50"
        title={t("push_unsupported_title")}
      >
        <BellOff size={14} strokeWidth={1.75} />
        {t("push_unsupported")}
      </span>
    );
  }

  if (state.kind === "denied") {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-fine text-[#ff8a72]"
        title={t("push_blocked_title")}
      >
        <ShieldAlert size={14} strokeWidth={1.75} />
        {t("push_blocked")}
      </span>
    );
  }

  if (state.kind === "active") {
    return (
      <button
        type="button"
        onClick={disable}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-pill bg-action/20 text-action-on-dark text-fine hover:bg-action/30"
        title={t("push_active_title")}
      >
        <BellRing size={14} strokeWidth={1.75} />
        {t("push_active")}
      </button>
    );
  }

  if (state.kind === "busy") {
    return (
      <span className="inline-flex items-center gap-1.5 h-9 px-3 text-fine text-white/60">
        <BellPlus size={14} strokeWidth={1.75} />
        {t("push_configuring")}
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
      {t("push_enable")}
    </button>
  );
}
