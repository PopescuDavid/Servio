"use client";

// Subscribes to `restaurants` UPDATE events for the current restaurant and
// calls `router.refresh()` whenever `menu_version` advances. The bumper
// trigger from `0008_menu_realtime.sql` increments it on every menu-row
// mutation (items / categories / item_options / item_option_choices), so a
// single subscription covers the entire menu surface.
//
// Why `restaurants` and not `items` directly: anon RLS on `items` requires
// `is_available = true`, which would silently drop the CDC event for an item
// the owner just disabled — the diner would never know the dish vanished.
// `restaurants` is anon-visible whenever `is_published = true`, so the bump
// always reaches the diner.

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/browser";

type Props = {
  restaurantId: string;
  initialMenuVersion: number;
};

export function MenuRealtimeRefresher({
  restaurantId,
  initialMenuVersion,
}: Props) {
  const router = useRouter();
  // Track the highest version we've already acted on so we don't double-refresh
  // on bursts of mutations (each one bumps; we want one refresh per burst).
  const lastSeenVersionRef = useRef<number>(initialMenuVersion);
  // Debounce successive bumps so a multi-row save (e.g. item + 5 options)
  // results in one refetch instead of six.
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`menu:restaurant:${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "restaurants",
          filter: `id=eq.${restaurantId}`,
        },
        (payload) => {
          const next = (payload.new as { menu_version?: number } | null)
            ?.menu_version;
          if (typeof next !== "number") return;
          if (next <= lastSeenVersionRef.current) return;
          lastSeenVersionRef.current = next;

          if (refreshTimerRef.current !== null) {
            window.clearTimeout(refreshTimerRef.current);
          }
          refreshTimerRef.current = window.setTimeout(() => {
            refreshTimerRef.current = null;
            router.refresh();
          }, 250);
        }
      )
      .subscribe();

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      supabase.removeChannel(channel);
    };
  }, [restaurantId, router]);

  return null;
}
