export default function KitchenDisplay() {
  return (
    <div className="flex flex-col gap-6">
      <h2>Kitchen display</h2>
      <p className="text-lead text-ink-80">
        Tablet-friendly. Shows paid orders only. Realtime via Supabase, station filter for kitchen/bar — wired up in the orders feature spec.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-canvas border border-hairline rounded-lg p-6 text-ink-muted min-h-[200px]">
            Order slot {i} (empty)
          </div>
        ))}
      </div>
    </div>
  );
}
