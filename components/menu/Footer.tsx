type Col = { head: string; links: string[] };

const COLS: Col[] = [
  { head: "Menu", links: ["Starters", "Mains", "Desserts", "Drinks", "Set menus"] },
  { head: "Dining", links: ["Reservations", "Private dining", "Events", "Gift cards"] },
  { head: "About", links: ["Our story", "The kitchen", "Sustainability", "Careers"] },
  { head: "Contact", links: ["Find us", "Call us", "Feedback", "Accessibility"] },
];

export function Footer({ restaurantName }: { restaurantName: string }) {
  return (
    <footer className="bg-parchment px-10 pt-16 pb-8 font-body">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-10 max-w-text mx-auto">
        {COLS.map((col) => (
          <div key={col.head}>
            <div className="text-caption font-semibold text-ink mb-3">{col.head}</div>
            <ul className="flex flex-col list-none m-0 p-0">
              {col.links.map((l) => (
                <li key={l} className="text-body text-ink-80" style={{ lineHeight: "2.41" }}>
                  <a href="#" className="text-inherit no-underline">
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-[#d0d0d0] pt-5 flex justify-between items-center max-w-text mx-auto flex-wrap gap-2">
        <span className="text-fine text-ink-muted">
          Copyright © 2026 {restaurantName} Restaurant. All rights reserved.
        </span>
        <div className="flex gap-5">
          <a href="#" className="text-fine text-ink-muted no-underline">Privacy</a>
          <a href="#" className="text-fine text-ink-muted no-underline">Terms</a>
          <a href="#" className="text-fine text-ink-muted no-underline">Allergens</a>
        </div>
      </div>
    </footer>
  );
}
