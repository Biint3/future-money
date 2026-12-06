# Search and sharing (plan.kontoro.app)

Set up 6 December 2026 with the first deploy to Cloudflare.

- **The page's tags** (`index.html` `<head>`): title and meta description aimed at "net worth planner / projection
  Denmark" searches; canonical `https://plan.kontoro.app/`; Open Graph and Twitter card with `public/og.png`
  (1200×630); icons `public/favicon.svg` and `public/apple-touch-icon.png`; light and dark `theme-color`.
- **Structured data**: one JSON-LD `WebApplication` (free, `FinanceApplication`, feature list) published by Kontoro's
  organization, with the same `@id` as kontoro.app's own (`https://kontoro.app/#organization`), so search engines
  join the two sites. Only describe what the page visibly offers: no FAQ markup without a visible FAQ.
- **Crawlers**: `public/robots.txt` allows everyone (AI answer engines included) and names the sitemap;
  `scripts/seo.mjs` writes `dist/sitemap.xml` with the build date after each build.
- **Without JavaScript** a `<noscript>` line says what the planner does (search engines render the page, but
  previews and some AI crawlers don't).
- **Links with Kontoro**: the footer links kontoro.app; Kontoro's landing page footer and its `llms.txt` link here.
- The share picture is drawn from an HTML card (sea band, account layers, magenta route); change the words in it if
  the title changes.

After a deploy that changes the address or adds pages: add `plan.kontoro.app` (or the new page) in Google Search
Console (the domain property for kontoro.app covers subdomains if it is a Domain property) and submit the sitemap.
