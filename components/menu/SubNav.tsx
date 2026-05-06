"use client";

type Props = {
  category: string;
  links: string[];
  activeLink?: string;
  onLinkClick?: (link: string) => void;
  onOrder?: () => void;
};

export function SubNav({ category, links, activeLink, onLinkClick, onOrder }: Props) {
  return (
    <nav
      className="sticky top-nav z-[900] h-subnav flex items-center px-[22px] gap-5 border-b border-black/[0.08]"
      style={{
        background: "rgba(245,245,247,0.85)",
        backdropFilter: "saturate(180%) blur(20px)",
        WebkitBackdropFilter: "saturate(180%) blur(20px)",
      }}
    >
      <span className="text-tagline font-semibold text-ink whitespace-nowrap">{category}</span>
      <div className="flex gap-4 flex-1 overflow-x-auto">
        {links.map((l) => {
          const isActive = activeLink === l;
          return (
            <a
              key={l}
              href={`#${l.toLowerCase()}`}
              onClick={(e) => {
                e.preventDefault();
                onLinkClick?.(l);
              }}
              className={
                isActive
                  ? "text-action font-semibold text-caption whitespace-nowrap"
                  : "text-ink font-normal text-caption whitespace-nowrap"
              }
            >
              {l}
            </a>
          );
        })}
      </div>
      <button
        onClick={onOrder}
        className="bg-action text-white rounded-pill px-[18px] py-2 text-body whitespace-nowrap"
      >
        Order
      </button>
    </nav>
  );
}
