// The floor view takes the whole screen below the top bar — no analytics
// padding, no card chrome. The parent dashboard layout already gives us
// the sticky top bar (sign-out, restaurant switch); we just break out of
// its `max-w-grid` + padding so the floor can be edge-to-edge on phones.

export default function FloorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="-mx-10 -my-12 sm:-mx-10 sm:-my-12 min-h-[calc(100vh-44px)] bg-[#0f0f12] text-white">
      {children}
    </div>
  );
}
