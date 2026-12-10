# TODO

- [ ] **Sounds** — subtle CRT/VHS sound design (mute toggle, degauss/magnet hum, hover/click ticks, respect user interaction & reduced motion)
- [x] **Domain** — connected custom domain (`kirdes.dev`) on Cloudflare Workers, updated canonical URLs & sitemap (R2 media bucket deferred until needed)
- [x] **Cache** — configured immutable `Cache-Control` for `/assets/*` and long-lived caching for `/lab/*` in `public/_headers`, plus `private, no-cache` for SSR HTML in `src/server.ts`
- [x] **Protect R2 and DB usage from abuse** — rate limiting (Cloudflare WAF + per-IP D1 rate limits), server-side validation, origin/referer checks (R2 caps deferred until R2 is adopted)
- [x] **Harden visit counter & reset D1 count** — hardened in `src/lib/visits.ts` (browser/scanner filtering + daily hashed-IP D1 dedup) and reset remote `kirdes-visits` D1 count to `0`
- [ ] **Lab experiments** — build remaining experiments for `/lab` slots (3–6+), capture seamless loops with the `DEV` recorder, and migrate media to R2 (`LAB_MEDIA_BASE`)
- [ ] **Rive animation character** — design & integrate interactive Rive character
- [x] **Review code** — fixed all 21 `oxlint` errors, formatted with `oxfmt`, verified 65/65 `en`/`fr` i18n key parity, and removed 5 unused components
- [ ] **Performance** — profile CPU/GPU/memory across desktop & mobile, keep fans quiet, optimize bundle size, video decoding, and initial load
- [ ] **Marquee visible-only video playback** — optionally restore live `<video>` loops in `LabMarqueeGallery.tsx` gated by `IntersectionObserver` (scoped to the marquee clip box so only 2–3 visible videos decode at once) and verify 120fps holds on ProMotion
- [ ] **Mobile & touch UX pass** — test touch drag/inertia on `/lab`, magnet hold, experiment canvas touch input, and HUD spacing on small viewports
- [x] **SEO, OG images & sitemap** — dynamically generated `/lab/$slug` (`en` + `fr` with `hreflang`) in `src/routes/sitemap[.]xml.ts` from `LAB_EXPERIMENTS`
- [x] **Redesign OG image (`public/og.jpg`)** — replaced with `1200×630` CRT intro finale (3 squares: full side → semi side → facing front with cyan/magenta phosphor split, scanlines, and `KIRDES.DEV` HUD)
- [ ] **Overall animation polish** — refine route transitions and micro-interactions across pages
- [x] **Security headers & CSP** — configured `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, and `Permissions-Policy` in `src/server.ts`
- [x] **Analytics & error monitoring** — enabled Workers Observability in `wrangler.jsonc` and whitelisted Cloudflare Web Analytics (`cloudflareinsights.com`) in CSP (`src/server.ts`)
