// Server-only helper: layer English translations onto option group /
// choice labels coming out of `order_items.options_snapshot`.
//
// The snapshot is RO-canonical (group_name + choice_label, written by
// place.ts at order time). Since migration 0034 added `name_en` to
// `item_options` and `label_en` to `item_option_choices`, we can look
// up the EN strings live via the IDs that place.ts now also persists
// in the snapshot. Orders that pre-date that snapshot extension fall
// through cleanly — no IDs → no overlay → RO labels stay.
//
// Designed to be cheap: callers gather every relevant {groupId,
// choiceId} pair across an entire batch of orders, then call
// `loadOptionEnOverlay` once. Two flat `IN (…)` selects, no joins.

import "server-only";

import { createClient } from "@/lib/supabase/server";

export type OptionEnOverlay = {
  groupNameById: Map<string, string>;
  choiceLabelById: Map<string, string>;
};

const EMPTY_OVERLAY: OptionEnOverlay = {
  groupNameById: new Map(),
  choiceLabelById: new Map(),
};

export async function loadOptionEnOverlay(
  groupIds: Iterable<string>,
  choiceIds: Iterable<string>
): Promise<OptionEnOverlay> {
  const gids = Array.from(new Set(Array.from(groupIds).filter(Boolean)));
  const cids = Array.from(new Set(Array.from(choiceIds).filter(Boolean)));
  if (gids.length === 0 && cids.length === 0) return EMPTY_OVERLAY;

  const supabase = createClient();
  const [groupsRes, choicesRes] = await Promise.all([
    gids.length > 0
      ? supabase.from("item_options").select("id, name_en").in("id", gids)
      : Promise.resolve({ data: [] as Array<{ id: string; name_en: string | null }> }),
    cids.length > 0
      ? supabase
          .from("item_option_choices")
          .select("id, label_en")
          .in("id", cids)
      : Promise.resolve({
          data: [] as Array<{ id: string; label_en: string | null }>,
        }),
  ]);

  const groupNameById = new Map<string, string>();
  for (const row of (groupsRes as { data: Array<{ id: string; name_en: string | null }> | null }).data ?? []) {
    const trimmed = row.name_en?.trim();
    if (trimmed) groupNameById.set(row.id, trimmed);
  }
  const choiceLabelById = new Map<string, string>();
  for (const row of (choicesRes as { data: Array<{ id: string; label_en: string | null }> | null }).data ?? []) {
    const trimmed = row.label_en?.trim();
    if (trimmed) choiceLabelById.set(row.id, trimmed);
  }
  return { groupNameById, choiceLabelById };
}

// Snapshot entry shape after place.ts started writing IDs alongside
// the canonical RO labels. `group_id` / `choice_id` may be missing on
// rows that pre-date that change — callers handle that by falling
// through to the canonical label.
export type SnapshotSelection = {
  group_id?: string | null;
  group_name?: string;
  choice_id?: string | null;
  choice_label?: string;
};

export function parseSnapshotSelections(raw: unknown): SnapshotSelection[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (e): e is SnapshotSelection => typeof e === "object" && e !== null
  );
}
