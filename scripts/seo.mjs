// After a build: writes dist/sitemap.xml with the build's date, so search engines see when the page last changed.
// robots.txt, the icons and the share picture (og.png) come from public/ as they are. The page's own tags (title,
// description, canonical, Open Graph, structured data) are in index.html's <head>. docs/SEO.md.
import { existsSync, writeFileSync } from 'node:fs';

const ORIGIN = 'https://plan.kontoro.app';
if (!existsSync('dist/index.html')) { console.error('seo: no dist/index.html; build first'); process.exit(1); }
const today = new Date().toISOString().slice(0, 10);
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${ORIGIN}/</loc><lastmod>${today}</lastmod></url>
</urlset>
`);
console.log(`seo: dist/sitemap.xml written (${today})`);
