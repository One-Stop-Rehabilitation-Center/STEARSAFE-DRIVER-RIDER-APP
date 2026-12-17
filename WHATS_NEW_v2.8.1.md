# STEARSafe v2.8.1

- Home screen: the Detroit billboard photo is back at the top of the welcome screen and the signed-in home screen (`src/v1/HomeBillboard.tsx`, `public/billboard-home*.jpg`).
- Medical courier repriced to market: $5 base + $1.75/mile, $25 minimum (15 mi = $31.25).
- Drivers no longer see their own ride requests in the open-jobs list.
- New `preview/` folder: a click-through demo of the real screens with demo data. Build with `node preview/build.mjs` (needs esbuild and tailwindcss installed).
- Tests: 17/17 unit, 38/38 end-to-end, type-check clean.
