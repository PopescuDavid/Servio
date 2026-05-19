// Ambient declaration so `import "./globals.css"` is a valid
// side-effect import for the TypeScript checker.
//
// Next.js's TypeScript plugin normally registers this via the
// `/// <reference types="next" />` directive in next-env.d.ts, but
// it only takes effect when the editor's TS Server uses the
// workspace TypeScript install (some VS Code setups default to the
// bundled version and silently skip the plugin) or when
// `.next/types/` is fully populated. Declaring it here makes the
// import shape explicit regardless of editor / cache state, and
// harmlessly merges with Next's identical declaration when the
// plugin IS active.
declare module "*.css";
