import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1d1d1f",
        "ink-muted": "#7a7a7a",
        "ink-80": "#333333",
        canvas: "#ffffff",
        parchment: "#f5f5f7",
        pearl: "#fafafc",
        cream: "#f9f5ee",
        "cream-deep": "#ede4d3",
        hairline: "#e0e0e0",
        divider: "#f0f0f0",
        action: "#0066cc",
        focus: "#0071e3",
        "action-on-dark": "#2997ff",
        "tile-1": "#272729",
        "tile-2": "#2a2a2c",
        "tile-3": "#252527",
      },
      fontFamily: {
        display: [
          "SF Pro Display",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Inter",
          "sans-serif",
        ],
        body: [
          "SF Pro Text",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Inter",
          "sans-serif",
        ],
        serif: [
          "Fraunces",
          "Cormorant Garamond",
          "Georgia",
          "Times New Roman",
          "serif",
        ],
      },
      fontSize: {
        "hero-display": ["56px", { lineHeight: "1.07", letterSpacing: "-0.028em" }],
        "display-lg": ["40px", { lineHeight: "1.10", letterSpacing: "0" }],
        "display-md": ["34px", { lineHeight: "1.47", letterSpacing: "-0.011em" }],
        lead: ["28px", { lineHeight: "1.14", letterSpacing: "0.007em" }],
        tagline: ["21px", { lineHeight: "1.19", letterSpacing: "0.011em" }],
        body: ["17px", { lineHeight: "1.47", letterSpacing: "-0.022em" }],
        caption: ["14px", { lineHeight: "1.43", letterSpacing: "-0.016em" }],
        fine: ["12px", { lineHeight: "1.0", letterSpacing: "-0.010em" }],
      },
      borderRadius: {
        none: "0px",
        xs: "5px",
        sm: "8px",
        md: "11px",
        lg: "18px",
        pill: "9999px",
      },
      boxShadow: {
        product: "rgba(0, 0, 0, 0.22) 3px 5px 30px 0px",
        lift: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px -8px rgba(20,16,12,0.18)",
        card: "0 1px 2px rgba(0,0,0,0.04), 0 1px 3px rgba(20,16,12,0.06)",
      },
      spacing: {
        section: "80px",
        nav: "64px",
        subnav: "52px",
        bar: "64px",
      },
      backdropBlur: {
        frosted: "20px",
      },
      backdropSaturate: {
        frosted: "1.8",
      },
      maxWidth: {
        text: "980px",
        grid: "1440px",
      },
      keyframes: {
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        "ping-slow": {
          "0%": { transform: "scale(1)", opacity: "1" },
          "75%, 100%": { transform: "scale(2.2)", opacity: "0" },
        },
      },
      animation: {
        "pulse-soft": "pulse-soft 1.6s ease-in-out infinite",
        "ping-slow": "ping-slow 1.6s cubic-bezier(0, 0, 0.2, 1) infinite",
      },
    },
  },
  plugins: [],
};

export default config;
