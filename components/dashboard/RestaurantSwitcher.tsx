"use client";

import { useRef } from "react";

import { switchRestaurant } from "@/lib/auth/actions";
import type { Membership } from "@/lib/auth/current";

export function RestaurantSwitcher({
  memberships,
  activeId,
}: {
  memberships: Membership[];
  activeId: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form action={switchRestaurant} ref={formRef}>
      <select
        name="restaurant_id"
        defaultValue={activeId}
        onChange={() => formRef.current?.requestSubmit()}
        className="
          h-8 rounded-sm bg-white/10 text-white text-caption px-2
          border border-white/20 hover:bg-white/15
          focus:outline-none focus:ring-2 focus:ring-action-on-dark/60
        "
        aria-label="Active restaurant"
      >
        {memberships.map((m) => (
          <option
            key={m.restaurant_id}
            value={m.restaurant_id}
            className="text-ink bg-canvas"
          >
            {m.restaurant.name}
          </option>
        ))}
      </select>
    </form>
  );
}
