// After a build: writes dist/_headers, the security headers a static host that reads that file serves with the
// page (Cloudflare Workers / Pages, Netlify). The content policy allows only this page's own inline scripts, by
// their hash (worked out here, so an edit can't silently break the page), the Monte Carlo worker (a blob: URL,
// src/ui/mc.ts), the service worker of the offline copy (sw.js) and the bundled font (data:). Connections only to the page's own site (the
// accounts under /api/, worker/); the one thing from elsewhere is Cloudflare's check in the account dialog.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const PAGE = 'dist/index.html';
if (!existsSync(PAGE)) { console.error('headers: no dist/index.html; build first'); process.exit(1); }
const page = readFileSync(PAGE, 'utf8');
const inline = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
// browsers hash the script as parsed: line ends are \n
const hashes = inline.map(code => `'sha256-${createHash('sha256').update(code.replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
const csp = [
  "default-src 'none'",
  // (and Cloudflare Turnstile, the check before a sign-in code: src/ui/humanCheck.ts, loaded only by the account dialog)
  `script-src ${hashes.join(' ')} https://challenges.cloudflare.com`,
  'frame-src https://challenges.cloudflare.com',
  // the Monte Carlo worker (blob:) and the offline copy's service worker (public/sw.js)
  "worker-src blob: 'self'",
  "style-src 'unsafe-inline'",
  "font-src data:",
  "img-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
writeFileSync('dist/_headers', [
  '/*',
  `  Content-Security-Policy: ${csp}`,
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: no-referrer',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  '  Cache-Control: no-cache',
  '',
].join('\n'));
console.log(`headers: dist/_headers written, ${inline.length} inline script(s) allowed by hash`);
