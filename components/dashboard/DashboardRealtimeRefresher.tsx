"use client";

// Keeps the owner / manager overview live.
//
// The dashboard is server-rendered (`force-dynamic`) — its KPIs, sales
// chart, peak-hours chart, and top-seller lists are all derived from
// `orders`. Without realtime the page is frozen between F5s, which is
// confusing when the owner is watching a busy floor: they settle a
// table on /dashboard/floor → revenue should tick up immediately on
// /dashboard.
//
// This component subscribes to `orders` CDC events scoped by restaurant
// and calls `router.refresh()`, which re-runs the server component and
// rehydrates the page with fresh data. Bursts (multiple lines closing
// inside one second) are coalesced into a single refresh so we don't
// hammer Postgres on every micro-event.
//
// Same auth handshake as FloorLive: with @supabase/ssr the session lives
// in cookies; we have to push the JWT into the browser realtime client
// before subscribing or RLS denies our SELECT and we get a silent zero-
// events socket.

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/browser";

type Props = { restaurantId: string };

export function DashboardRealtimeRefresher({ restaurantId }: Props) {
  const router = useRouter();
  // Debounce window — long enough to absorb a "settle table" burst
  // (orders → paid for every order on the session) into one refresh,
  // short enough that the dashboard feels immediate.
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    // Visibility-aware poll fallback. If the websocket silently dies
    // (Fast Refresh in dev, network blip in prod) the page would
    // otherwise freeze until the user navigates away and back. 15s is
    // generous enough to be a no-op when realtime works.
    let realtimeOk = false;
    const pollId = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (!realtimeOk) router.refresh();
    }, 15000);

    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible") {
        // Tab is in the background — skip the refresh so we don't burn
        // server time on a page nobody is reading. The visibilitychange
        // listener below will fire one when the tab comes back.
        return;
      }
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        router.refresh();
      }, 400);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session?.access_token) {
        supabase.realtime.setAuth(session.access_token);
      }

      channel = supabase
        .channel(`dashboard:${restaurantId}`)
        .on(
          "postgres_changes",
          {
            // Any orders mutation is worth re-pulling KPIs for: new orders
            // (INSERT), status flips (UPDATE: pending_payment→paid, settle,
            // abandon), and rare deletions.
            event: "*",
            schema: "public",
            table: "orders",
            filter: `restaurant_id=eq.${restaurantId}`,
          },
          () => scheduleRefresh()
        )
        .subscribe((status) => {
          realtimeOk = status === "SUBSCRIBED";
          if (process.env.NODE_ENV !== "production") {
            // eslint-disable-next-line no-console
            console.log("[dashboard realtime]", status);
          }
        });
    })();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(pollId);
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      if (channel) supabase.removeChannel(channel);
    };
  }, [restaurantId, router]);

  return null;
}
