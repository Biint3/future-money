# Search and sharing (plan.kontoro.app)

Set up 6 December 2026 with the first deploy to Cloudflare.

- **The page's tags** (`index.html` `<head>`): title and meta description aimed at "net worth planner / projection
  Denmark, Spain, Switzerland" searches; canonical `https://plan.kontoro.app/`; Open Graph and Twitter card tags
  (X reads its own `twitter:*` ones first) with `public/og.png` (1200×630), linked as `og.png?v=2`: raise the number
  when the picture changes, since X and others keep a shared link's picture for days; icons `public/favicon.svg` and `public/apple-touch-icon.png`; light and dark `theme-color`.
- **Structured data**: one JSON-LD `WebApplication` (free, `FinanceApplication`, feature list) published by Kontoro's
  organization, with the same `@id` as kontoro.app's own (`https://kontoro.app/#organization`), so search engines
  join the two sites. Only describe what the page visibly offers: no FAQ markup without a visible FAQ.
- **Crawlers**: `public/robots.txt` allows everyone (AI answer engines included) and names the sitemap;
  `scripts/seo.mjs` writes `dist/sitemap.xml` with the build date after each build.
- **Without JavaScript** a `<noscript>` line says what the planner does (search engines render the page, but
  previews and some AI crawlers don't).
- **Links with Kontoro**: Kontoro's landing page footer and its `llms.txt` link here. The planner sends people to try
  Kontoro from four places, every link tagged `?from=planner` so Kontoro's owner stats (Usage › Visits) count them as
  "Net worth planner" (the page sends no referrer, so the tag is the only way to tell): a callout under "Where you stand
  today" (Try Kontoro's demo: `kontoro.app/?demo=alex&lang=en&from=planner`, and About Kontoro: `kontoro.app/?from=planner`),
  a line in Plan vs. reality (check-ins from Kontoro's export), a line under Import a file, and the footer. Kontoro carries
  the tag from its home page to the demo and the sign-up.
- The share picture is drawn from an HTML card (sea band, account layers, magenta route); change the words in it if
  the title changes.

After a deploy that changes the address or adds pages: add `plan.kontoro.app` (or the new page) in Google Search
Console (the domain property for kontoro.app covers subdomains if it is a Domain property) and submit the sitemap.
