# Portfolio Workspace Rules

## File Naming

- **React components** (`src/components/*.tsx`): `PascalCase` (e.g. `WireframeArtifact.tsx`, `GpuBackdrop.tsx`).
- **Non-component files** (`src/lib/*.ts`, utilities, helpers): `kebab-case` (e.g. `theme-transition.ts`).

## Architecture & Styling

- **Stack**: TanStack Start (React 19), Tailwind CSS v4, Paraglide JS (`en` default + `fr`), TypeGPU.
- **TanStack Start server functions**: Use `.validator(...)` (not `.inputValidator(...)`).
- **SSR-first preferences**: Persist visual preferences (`theme`, `palette`) in SSR cookies to avoid client flash; do not use `localStorage` or `sessionStorage` for visual state.
- **Styling**: Use OKLCH `light-dark()` CSS tokens (`--background`, `--foreground`) and Tailwind v4 `@utility` rules in `src/styles.css` rather than `.dark:` utility classes.
- **Animations**:
  - Prefer vanilla JS, CSS, SVG/SMIL, or TypeGPU (no paid animation libraries).
  - Respect `prefers-reduced-motion: reduce`.
  - Sync animations to `document.documentElement.dataset.vhs === 'paused'` (except `MousePosition`).
  - Never combine two classes that both set the `animation` shorthand (e.g. `.vhs-glitch-pop` and `.text-boil`) on the same element; nest them on separate wrappers.

## Verification

- Use `bun` for installs and builds.
- Verify changes with `bun run build && ./node_modules/.bin/tsc --noEmit`.
