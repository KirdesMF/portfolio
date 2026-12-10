# TODO

- [ ] **Sounds** — subtle CRT/VHS sound design (mute toggle, degauss/magnet hum, hover/click ticks, respect user interaction & reduced motion)
- [ ] **Domain** — connect custom domain (`kirdes.dev`) on Cloudflare Workers & R2 media bucket (with CORS for WebGPU `copyExternalImageToTexture`), update canonical URLs & sitemap
- [ ] **Cache** — `Cache-Control` headers for immutable static assets, R2 lab videos/posters, and edge caching strategy
- [x] **Protect R2 and DB usage from abuse** — rate limiting (Cloudflare WAF + per-IP D1 rate limits), server-side validation, origin/referer checks (R2 caps deferred until R2 is adopted)
- [ ] **Harden visit counter & reset D1 count** — code hardened in `src/lib/visits.ts` (browser/scanner filtering + daily hashed-IP D1 dedup); run `bunx wrangler d1 execute kirdes-visits --remote --command "UPDATE visits SET count = 0 WHERE id = 1;"` after deploying
- [ ] **Lab experiments** — build remaining experiments for `/lab` slots (3–6+), capture seamless loops with the `DEV` recorder, and migrate media to R2 (`LAB_MEDIA_BASE`)
- [ ] **Rive animation character** — design & integrate interactive Rive character
- [ ] **Review code** — full audit of routes, shaders, server functions, accessibility, i18n (`en`/`fr`), and dead code cleanup
- [ ] **Performance** — profile CPU/GPU/memory across desktop & mobile, keep fans quiet, optimize bundle size, video decoding, and initial load
- [ ] **Mobile & touch UX pass** — test touch drag/inertia on `/lab`, magnet hold, experiment canvas touch input, and HUD spacing on small viewports
- [ ] **SEO, OG images & sitemap** — add `/lab` and `/lab/$slug` to `src/routes/sitemap[.]xml.ts`, and verify Open Graph / Twitter previews per route
- [ ] **Overall animation polish** — refine route transitions and micro-interactions across pages
- [x] **Security headers & CSP** — configured `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, and `Permissions-Policy` in `src/server.ts`
- [ ] **Analytics & error monitoring** — lightweight privacy-friendly analytics (e.g. Cloudflare Web Analytics) and Workers error logs/alerts
