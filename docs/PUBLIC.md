# Making future-money public: analysis and plan

6 December 2026. Based on the code at this commit, the live artifact's declaration and the artifact runtime's own documentation. Places where the behaviour for other people is not documented or not verified are marked **Unverified**. Decisions still open: where to host (section 1) and which licence (section 3).

## Summary

- The app is technically close to ready for a static public site: no backend, no analytics, no `fetch`, all maths in the browser. The only external request is the Google Fonts stylesheet.
- **One real blocker**: a build made on a machine that has `src/defaults.local.json` bakes those figures into `dist/index.html` as the first-run inputs every visitor sees, and as the fallback for missing fields in the engine. Verified with a test build (below). A guard is a few lines.
- **Recommendation**: make a GitHub Pages site, built by GitHub Actions from the public repo, the public home of the app (anyone, no account, no data leaves the device). Keep the claude.ai artifact as the owner's own copy with account sync, and share it more widely only after testing with a second account how per-user storage behaves for people outside the owner's organization.
- Before going public: the build guard, a visible "not financial advice / assumptions" note and a privacy note, a LICENSE, self-hosted font, fix one contradictory pending-legislation sentence, and a yearly rates process (2027 starts in under four weeks).

## 1. Hosting options

### (a) Share the claude.ai artifact

What the code and the artifact show:

- Live artifact "Net Worth Projection" is shared with the owner only (`read: "owner"`). It declares `db`, `downloads` and `user` with `scopes: ["profile", "email"]`; the database has no custom rules (platform defaults).
- `src/ui/cloud.ts` finds the runtime by polling for `window.claude.use` for up to 3 s (`claudeUse`). Then it calls `use('db')` and `use('user')`; if either is `null` it falls back to the browser copy (`local`). If `user.me()` gives no `id` it shows `signedOut`. Otherwise it reads and writes two documents, `data/users/<id>/state` and `data/users/<id>/track`, keyed by the viewer's own opaque id.
- The runtime documents `data/users/<id>/` as "private even from the owner", and `id` as an opaque id from `user.id()`/`me()`. The app never builds a path from anything but the viewer's own `me().id`, and it never reads other users' paths or any shared collection. So by design one visitor cannot read another's plan, and the owner cannot read visitors' plans. The default rules ("signed-in people read shared docs") only matter for documents outside `data/users/`, and the app writes none.
- The newer of the browser copy and the account copy wins on load (`newerCopy`), per viewer. Visitors start from the example inputs (or whatever was baked into the build, see section 2).
- The `email` scope is requested but not used: `status.email` is stored and never shown (`main.ts`: "The account's email is never shown"). Dropping `email` (and `profile`) from the declaration keeps the same behaviour with less personal data requested.
- Inside claude.ai the page runs under a content security policy: `fetch` to other hosts is blocked, Google Fonts is allowed, Web Workers from `blob:` work (the Monte Carlo worker is inlined), `window.print` and page-started downloads are refused (the app already routes exports through the `downloads` capability), service workers are refused (no offline/PWA there).

**Unverified, needs a test before relying on it:**

- Whether a "public" share opens for people without a Claude account, or only for signed-in users. The runtime docs say `db` is `null` when signed out (the app then shows "Saved in this browser only", which is fine), but they do not say whether a signed-out visitor can open the page at all.
- Whether `user` and `db` resolve for signed-in visitors outside the owner's organization. The `user` docs say it answers for "the owner's organization and invited guests; others are absent". If it is absent for public visitors, the app silently falls back to the browser copy (no harm, but no account sync).
- Storage quotas, rate limits or costs for many visitors' `data/users/` documents, and whether they count against the owner.
- In Team/Enterprise organizations the owner and editors can usually see which colleagues opened an artifact and when; the docs also say anyone who can read a db document can see when it was last written. For per-user private paths this should be only the user, but it is worth confirming.
- Files of a version are reviewed after publishing before people outside the organization can open it; the current build has only 2 `data:` URIs, well under the documented limit, but the review result is only visible by trying.
- Viewers of a shared artifact stay on the shared version until the owner moves it forward in the share menu, so each release needs that extra step.

Test plan: share to one invited guest (second account, other organization) and with a public link; open in a signed-out private window; check the save line ("Saved to your account" vs. "in this browser"), that each account sees only its own plan, and that the owner's `db` view shows nothing of the guest's.

Trade-offs: zero hosting work and account sync across devices; but it depends on a platform whose rules for outside visitors are not fully documented here, visitors may need a Claude account, the page sits inside claude.ai's frame (no print, no offline), and support/feedback has no natural home.

### (b) Static site (GitHub Pages, Netlify, Cloudflare Pages)

- `vite.config.ts` already uses `base: './'`, so the build works under a sub-path such as `https://<user>.github.io/future-money/`. Either `npm run build` (separate JS/CSS files, cacheable) or `npm run build:single` (one file) works.
- Cloud save degrades cleanly: with no `window.claude`, `claudeUse()` returns `null` after 3 s and the status becomes `local` ("Saved in this browser"). Inputs live in `localStorage` under `nw-proj-v1`; export/import files are the way to move between devices. Exports fall back to an ordinary `<a download>`.
  - Small fixes for a public site: the `local` tooltip says "Open the app in Claude, signed in, to also keep a private copy in your account", which is odd off Claude; reword (e.g. "Your inputs stay in this browser; nothing is sent anywhere"). The 3 s poll also delays the status line; harmless.
- GitHub Pages: free for a public repo; add a workflow (`actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`) that runs `npm ci && npm test && npm run typecheck && npm run build` on `main` and deploys `dist/`. CI never has `defaults.local.json` (gitignored), so CI-built files are safe by construction.
- Custom domain: a `CNAME` file (or the Pages setting) plus a DNS record; HTTPS is provided automatically. Netlify and Cloudflare Pages are equivalent, connect the repo, and also let you set security headers (a `Content-Security-Policy` that only allows self, inline, `blob:` workers and no third-party hosts once the font is self-hosted).
- Outside the claude.ai frame, print works (the roadmap notes this) and a PWA/offline mode becomes possible later.

Trade-offs: anyone can use it with no account and no data leaving the device; easy to link a feedback channel; standard hosting. No cross-device sync (export/import only).

### (c) Both

Same source, two builds: the GitHub Pages site as the public face, the artifact for the owner (and optionally invited people) with sync. The code already handles both at runtime, so this costs only the deployment workflow and remembering to move the artifact's shared version forward.

### (d) Hosting on kontoro.app

**How kontoro.app is hosted** (read from the Kontoro repository, `biint3/finance-app`, on 2026-12-06): one Cloudflare
Worker, `finance-app` (`worker/wrangler.jsonc`), on the custom domain `kontoro.app`, so the domain's DNS is on
Cloudflare. It serves the Expo web export from `dist/` as static assets with the Worker running first for every
request: `/api/*` is the app's server (Durable Objects per user, KV backups, crons), the public pages are written
under `dist/about/` by `web/landing/build.js` and mapped by the Worker to `/`, `/es/`, `/signin/`, the split-expenses
calculator and so on (`/` is the landing page without a session and the app with one), and any other address falls
back to the app (`not_found_handling: single-page-application`). `dist/_headers` (written by `web/build-sw.js`) sets a
strict content policy: scripts only from the app and its own inline scripts by hash; the public pages get their own.
A service worker (`web/sw.js`) answers every page opened on the origin, falling back to the kept app when the network
is slow. Deploys are by hand: `npm run deploy` (a guard that the checkout has `origin/master`, the web build, then
`wrangler deploy`); GitHub CI only checks.

**Recommended: its own subdomain, `plan.kontoro.app`, as a second Worker** (this repository's `wrangler.jsonc`):
- Nothing in Kontoro changes, and Kontoro's content policy, service worker, "unknown address → app" rule and
  `localStorage` can't touch the planner (and the other way round): a subdomain is another origin.
- Deploys itself: every push to `main` runs `.github/workflows/deploy.yml` (tests, typecheck, build with the public
  check, then `wrangler deploy`). It needs two repository secrets, `CLOUDFLARE_API_TOKEN` (a token from the "Edit
  Cloudflare Workers" template) and `CLOUDFLARE_ACCOUNT_ID`; without them it deploys nothing and says so. By hand,
  as before: `npx wrangler login` once (the account that holds kontoro.app), then `npm run deploy`. Cloudflare
  made the DNS record and the certificate on the first deploy.
- The build writes `dist/_headers` (`scripts/headers.mjs`): a strict content policy (the page's inline scripts by
  hash, the Monte Carlo worker as `blob:`, the font as `data:`, no connections out but Cloudflare's human check in the account dialog), no framing, no referrer.
  Checked in Chromium with those headers: no violations, the simulations run, the font loads.
- To use another name, change the `routes` pattern in `wrangler.jsonc`. Link to it from Kontoro's landing page.
- The GitHub Pages workflow (`.github/workflows/pages.yml`) stays as a fallback; not needed with Cloudflare.

**Alternative: a page of kontoro.app itself, e.g. `kontoro.app/net-worth-planner/`**, like the split-expenses
calculator (same domain for search). It needs changes in the Kontoro repository, under its rules: copy the built file
into `dist/` after `expo export` (which empties it) in `web:build`; a `_headers` block for that path with this page's
policy (Kontoro's own `/*` policy blocks its inline scripts and `blob:` worker); leave that path out of the service
worker's page answers (else a slow network shows the Kontoro app) and of `build-sw.js`'s offline list; map the
address in the Worker if it should be indexed (other HTML gets `noindex`). Kontoro's `CLAUDE.md` also asks for every
text in English and Spanish and its own look (`docs/DESIGN.md`), so the page would need a Spanish version and
Kontoro's styling. Its `localStorage` would be shared with the app (the `nw-proj-*` keys don't clash).

Outside Claude the "private copy in your Claude account" is off. On plan.kontoro.app the site's own accounts take
its place (section (e)); anywhere else inputs stay in the browser, and Export/Import moves them between devices.

### (e) Accounts on plan.kontoro.app (sign up with an email code)

Since 7 Dec 2026 the Worker also answers `/api/*` (`worker/`; `wrangler.jsonc` sends only those addresses to it,
every other one is served from the files directly):
- **Sign up or sign in** with a 6-digit code by email (10 minutes, 5 tries), no password. A new email makes an account
  on its first code. The session is a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`__Host-plan`),
  stored only as its SHA-256, for 180 days from its last use. Writes are refused unless the browser's `Origin` is the
  site itself.
- **What is kept**: one Durable Object, `PlanDB` (SQLite), holds each account's email, its sessions, a pending code's
  hash, and the saved plan: the same `state` and `track` parts as the Claude account copy, as JSON, with the save
  time that decides between copies (the newer wins; an older one from another device is refused and the page takes
  the newer). Plus counters for the limits, kept a day. Nothing else: no names, no addresses, no analytics.
- **Who can read it**: the person, signed in. The owner of the Cloudflare account can technically read the database
  (it is not end-to-end encrypted); the in-app note says the account holds the email and the plan.
- **Deleting**: *Delete my account* in the account dialog removes the email, sessions and plan at once, and the email from the
  limits' counters.
- **Email**, from `Net worth planner <hello@kontoro.app>` (`MAIL_FROM` in `wrangler.jsonc`), by either of two
  ways (`worker/mail.ts`), tried in this order:
  1. **Cloudflare Email Service**, through the `send_email` binding `EMAIL`, once `MAIL_VIA` is `"cloudflare"` in
     `wrangler.jsonc` (empty until then). Before switching it on: onboard kontoro.app in the Cloudflare dashboard
     (Email › Email Service; it adds the domain's sending DNS records), and be on the **Workers Paid** plan: on
     Workers Free, Email Service only sends to the account's verified addresses, not to visitors' inboxes (per
     Cloudflare's Email Service docs, Dec 2026; recheck when switching on). Kontoro's own email through Resend is not
     affected.
  2. **Resend**, the same account and domain Kontoro uses, with the Worker secret `RESEND_API_KEY` (set it once with
     `npx wrangler secret put RESEND_API_KEY`, or add a repository secret of that name and the deploy stores it).
     Also the fallback when a Cloudflare send fails. Resend's free plan sends 100 emails a day across both apps.
  **With neither, sign-up is off**: `/api/me` says `mail: false`, the page shows no sign-up and saves in the browser as
  before. Either way the page keeps to 40 codes a day (`LIMITS` in `worker/api.ts`): 25 for people who
  have an account and 15 for everyone else, so strangers can't use up the codes of the people already in. Also 5 an
  hour and 10 a day to one email, 20 an hour from one address, and 5 a day from one address to new emails.
- **The human check** (Cloudflare Turnstile, `worker/human.ts`, `src/ui/humanCheck.ts`): built, and on once the Worker
  has both secrets. In the Cloudflare dashboard: Turnstile › Add widget (hostname plan.kontoro.app, mode Managed), then
  Workers › future-money › Settings › Variables and Secrets, add `TURNSTILE_SITEKEY` and `TURNSTILE_SECRET` as secrets.
  The page loads it only when the account dialog asks for an email. Without a passed check (blocked, or a script) 5
  codes a day in all still go out. To switch it off, delete a secret.
- **Locally**: `npm run build:single`, then `npx wrangler dev` with `DEV_MAIL=1` in `.dev.vars` (gitignored): the
  codes are written to the log instead of sent. With `MAIL_VIA=cloudflare` there instead, wrangler simulates the
  Email Service binding: it logs each email and writes its text and HTML under `.wrangler/tmp/email/`.
- The offline copy's service worker never answers `/api/`. The Claude artifact, a file and the GitHub Pages copy have
  no `/api/`: the page finds none (`account.ts probe`) and works as before.

## 2. Privacy and safety

### `defaults.local.json` is baked into builds (blocker)

`src/engine/defaults.ts`:

```ts
const local = import.meta.glob('../defaults.local.json', { eager: true, import: 'default' }) as Record<string, Partial<Inputs>>;
export const DEFAULTS: Inputs = { ...EXAMPLE_DEFAULTS, ...(Object.values(local)[0] ?? {}) };
```

- Eager `import.meta.glob` inlines the JSON at build time. Test: a copy of the repo in a scratch folder with a `defaults.local.json` holding two sentinel numbers, built with `vite build --mode single`: both sentinels appear in `dist/index.html` as a literal object (`{salary:…,cash:…}`).
- Where it flows: `freshInputs()` in `src/ui/state.ts` (the first-run and Reset inputs every visitor sees) and `simulate()` (`{ ...DEFAULTS, ...inp }` fills missing fields). So a personal build would show the owner's figures to every new visitor and Reset would bring them back. It also means `npm test` on the owner's machine runs with different defaults than CI.
- Not present in this checkout and never committed (no `*.local.json` in git history). The current `dist/index.html` here was built without it. It was not checked whether earlier artifact versions were built on a machine that had one; check the version that is shared before sharing.

Proposed guards (any one closes the hole, the first two together are best):

1. Only use the local file in the dev server: `...(import.meta.env.DEV ? (Object.values(local)[0] ?? {}) : {})`. Tested with the equivalent `import.meta.env.MODE === 'personal'` condition: the sentinels disappear from the single-file build (Vite replaces the constant and the import is tree-shaken). Tests (`MODE === 'test'`) also stop seeing personal values.
2. A post-build check script (`npm run check:public`, run after `build` and `build:single`): if `src/defaults.local.json` exists, fail when any of its numeric values with 4+ digits or its strings appear in `dist/`. In CI, also assert `src/defaults.local.json` does not exist.
3. Optionally drop the file altogether: the owner's figures already live in the browser and the Claude account copy, so personal defaults in the build are no longer needed.

### Other personal data and outbound requests

- No analytics, trackers, `fetch`, `XMLHttpRequest`, `sendBeacon` or WebSocket in `src/` or `index.html`.
- **Google Fonts**: `index.html` loads Overpass from `fonts.googleapis.com` (and the font files from `fonts.gstatic.com`), which sends each visitor's IP address to Google. German courts have found this a GDPR issue for EU sites. Self-host or inline Overpass (SIL OFL, allows bundling) or use the system font stack already in the CSS fallback.
- Personal references: the Model check panel (`src/ui/panels.ts`) names the owner's original spreadsheet file and sheet. Not a figure, but meaningless to strangers; reword to "the original spreadsheet". `docs/NIGHT_LOG.md` is a work log; no figures seen, but review before pointing people at the repo.
- Example defaults in `src/engine/defaults.ts` are round sample figures and say so.
- Imported `.xlsx` and backup files are read locally only. Strings from them (plan, home, scenario names) end up in HTML; this is self-XSS at worst on a static site (no shared data), and per-user private on the artifact. Worth a quick escaping audit before going public.

### Existing CI

`.github/workflows/ci.yml` runs on every push and PR: `npm ci`, `npm test`, `npm run typecheck`, `npm run build:single`. It does not deploy and does not check the built file. Extend it with the public-build check and add a separate Pages deploy job on `main`.

## 3. Product readiness for strangers

| Area | Status (evidence) | Gap |
|---|---|---|
| First run | A "These are example figures" banner points to date of birth, salary, living costs and balances (`#firstRun`, hidden after the first change). Example plan: Denmark, € display, one planned home. | Fine. Consider defaulting display to DKK when the country is Denmark. |
| Disclaimer | README says "Not financial advice". The page itself has no such sentence, no footer. | **Must add** a short visible note: planning model, simplified rules, not advice, rates as of 2026, check with skat.dk / an adviser. |
| Assumption caveats | Rules used tab lists rules and "Not yet modelled" items; `rates-2026.ts` comments that 2027+ ASK caps need legislation. | **Contradiction**: the engine uses the 2027–2029 ASK caps, the Rules table says "per the Nov 2026 agreement" without "pending legislation", and the note below says "Not yet modelled: … the ASK cap agreement still needing legislation". Fix the wording and flag it where the ASK cap is shown. |
| Language | English with Danish terms glossed (per CLAUDE.md conventions). | Fine for expats in Denmark; a Danish UI is a later idea. |
| Currency | € or DKK, today's money or nominal; exchange rates are inputs. | Fine. |
| Accessibility | `lang="en"`, labelled segmented controls with `aria-pressed`, tabs with roles, charts with `role="img"` and `aria-label`, 44 px targets on phones, `prefers-reduced-motion` respected, keyboard alternatives for dragging events. | Not audited in a browser here. Run axe/Lighthouse; charts need a text alternative beyond the label (the year table partly serves). |
| Mobile | Many `max-width` media queries; scenario bar becomes a select on phones. | Not tested on devices here. |
| Performance | `dist/index.html` 1,344,185 bytes, about 458 KB gzipped. ECharts imported whole (`import * as echarts from 'echarts'`). Monte Carlo in a Web Worker with a main-thread fallback. | Switching to `echarts/core` with only the used charts would cut the bundle noticeably. For Pages, `npm run build` (split files) caches better than the single file. |
| Browser support | Theme colours rely on CSS `light-dark()` (Chrome/Edge 123+, Firefox 120+, Safari 17.5+), plus `:has()` and `text-wrap`. | Older browsers lose the colour scheme. State a minimum or add fallbacks. |
| Error handling | Storage is wrapped in try/catch; cloud errors fall back; worker `onerror` handled; download errors explained. | No global error handler: a script error leaves "Projecting your net worth…". Add a `window.onerror` / `unhandledrejection` message with a link to report it. |
| Licence | No `LICENSE` file; `package.json` has no `license` and `private: true`. | Public code without a licence is "all rights reserved". Pick one (MIT or Apache-2.0 for permissive, AGPL-3.0 to keep forks open). Bundled ECharts is Apache-2.0 and its notice is stripped by minification: add a credits/licences note (ECharts, Overpass OFL). |
| Privacy note | Save line explains browser vs. account copy. | Add a short privacy note: what is stored where, nothing sent elsewhere (static site), Claude account copy only visible to the signed-in user (artifact), how to delete (Reset + clear site data / export). |
| Tax rates currency | Only `tax/dk/rates-2026.ts`; later years indexed by the user's "threshold indexation" input. `docs/RATES.md` checked 2026-12-05 and notes a proposed threshold freeze from 2027. Spain, US, Switzerland are also 2026 rules. | ✅ Denmark's 2027 amounts are in (21 Dec 2026). Before: income year 2027 starts in under four weeks. Add a yearly checklist (new `rates-YYYY.ts`, sources in RATES.md, UI label "Denmark (2027 rules)") and show "rules as of" on the page. |
| Support / feedback | None on the page. | Link GitHub Issues (or Discussions) from a footer; on claude.ai links open outside the frame. |

## 4. Plan

### Must do before going public

1. ✅ (534eb1a) **Guard personal defaults** (S): `import.meta.env.DEV` condition in `defaults.ts`, a `check:public` post-build script, CI step that fails if `src/defaults.local.json` exists. Re-check the artifact version that will be shared.
2. ✅ Footer. **Disclaimer and assumptions note** on the page (S): not advice, simplified, rules as of 2026, pending legislation named.
3. ✅ Rules panel, ASK help line, footer. **Fix the ASK cap wording** in the Rules panel and flag "pending legislation" where the cap is used (S).
4. ✅ Footer and tooltip. **Privacy note** and reword the off-Claude save tooltip (S).
5. ✅ Overpass variable (Latin) bundled. **Self-host the font** (or system fonts) so no third-party request remains (S).
6. Notices ✅ (`THIRD_PARTY_NOTICES.md`, linked from the footer). **LICENSE** still open: the owner's choice (MIT for the widest reuse, or AGPL-3.0 so hosted copies must share their changes) (S).
7. ✅ Cloudflare: `wrangler.jsonc` + `npm run deploy` for `plan.kontoro.app`, headers from `scripts/headers.mjs`; GitHub Pages workflow as a fallback. **Pages deployment workflow** with tests, typecheck, build, public check; optional custom domain (S–M).
8. ✅ **Global error message** with a report link; footer with GitHub Issues link and version/date (S).
9. Banner ✅ (the footer names the rules' years); Denmark's 2027 amounts ✅ 21 Dec 2026 (the law as it stands; the November reform once passed, `docs/RATES.md`). Spain, the US and Switzerland still 2026. **Rates for 2027** or an explicit "2026 rules, indexed" banner from 1 January 2027 (M; depends on what is enacted).
10. If also sharing the artifact: drop the `email`/`profile` scopes, run the two-account and signed-out tests above, then share (S, plus waiting on results).

### Nice to have

- Modular ECharts imports to shrink the bundle; split build for Pages (M).
- Accessibility pass with axe/Lighthouse and a screen reader; text summaries for key charts (M).
- Browser-support fallback for `light-dark()` or a stated minimum (S).
- Escape audit of user-provided strings in HTML templates (S–M).
- Reword the Model check panel's spreadsheet reference; review `docs/NIGHT_LOG.md` (S).
- Default DKK display for Denmark; a short "how to read this" tour (S–M).
- PWA/offline on the static site (M; not possible inside claude.ai).
- Danish translation (L).
- Yearly rates routine documented in `docs/RATES.md` with a test that fails when the current year has no rates file (S).
