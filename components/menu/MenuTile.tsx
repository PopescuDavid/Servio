type Theme = "light" | "parchment" | "dark";

type Props = {
  id?: string;
  theme: Theme;
  headline: string;
  tagline: string;
  imgColors: [string, string];
  onOrder?: () => void;
  onLearnMore?: () => void;
  children?: React.ReactNode;
};

const THEME_BG: Record<Theme, string> = {
  light: "bg-canvas",
  parchment: "bg-parchment",
  dark: "bg-tile-1",
};

export function MenuTile({ id, theme, headline, tagline, imgColors, onOrder, onLearnMore, children }: Props) {
  const isDark = theme === "dark";
  return (
    <section id={id} className={`${THEME_BG[theme]} px-10 py-section flex flex-col items-center text-center gap-4`}>
      <h2 className={isDark ? "text-white" : "text-ink"}>{headline}</h2>
      <p className={`text-lead ${isDark ? "text-[#cccccc]" : "text-ink"}`}>{tagline}</p>
      <div
        className="rounded-[14px] shadow-product my-4"
        style={{
          width: 220,
          height: 150,
          backgroundImage: `linear-gradient(135deg, ${imgColors[0]}, ${imgColors[1]})`,
        }}
        aria-hidden
      />
      <div className="flex gap-3 justify-center mt-2">
        <button
          onClick={onOrder}
          className="bg-action text-white rounded-pill px-[22px] py-[11px] text-body"
        >
          Order now
        </button>
        <button
          onClick={onLearnMore}
          className={
            isDark
              ? "rounded-pill px-[22px] py-[11px] text-body bg-transparent text-white border border-white/40"
              : "rounded-pill px-[22px] py-[11px] text-body bg-transparent text-action border border-action"
          }
        >
          Learn more
        </button>
      </div>
      {children}
    </section>
  );
}
