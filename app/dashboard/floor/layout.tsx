// The floor view takes the whole screen below the top bar — no analytics
// padding, no card chrome. The parent dashboard layout already gives us
// the sticky top bar (sign-out, restaurant switch); we just break out of
// its `max-w-grid` + padding so the floor can be edge-to-edge on phones.
//
// Negative margins MUST mirror the parent dashboard layout's responsive
// padding at every breakpoint, otherwise we either leak the parchment
// background on the sides (margins too small) or push content under the
// sticky top bar (margins too big).

export default function FloorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="-mx-4 -my-6 sm:-mx-6 sm:-my-10 lg:-mx-10 lg:-my-12 min-h-[calc(100vh-64px)] bg-[#0f0f12] text-white">
      {children}
    </div>
  );
}
