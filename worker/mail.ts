// Sending the sign-in codes, from MAIL_FROM (an address of kontoro.app). Two ways, tried in this order:
// - Cloudflare's own Email Service: the `send_email` binding EMAIL (wrangler.jsonc), used when MAIL_VIA is
//   "cloudflare". Needs kontoro.app onboarded in the dashboard (Email › Email Service) and, to reach any inbox rather
//   than the account's verified addresses, the Workers Paid plan (docs/PUBLIC.md §1 (e)).
// - Resend's API, with the RESEND_API_KEY secret (the same account Kontoro sends from); also the fallback when
//   Cloudflare's send fails.
// With neither there is no sign-up (the page keeps saving in the browser only), except on a local server with
// DEV_MAIL=1 (in .dev.vars), where the code is written to the log.
import type { Mail } from './api';

/** Cloudflare's `send_email` binding, as far as it is used here. */
export interface SendEmail {
  send(m: { from: { email: string; name?: string }; to: string; subject: string; text: string; html: string }): Promise<unknown>;
}
export interface MailEnv { EMAIL?: SendEmail; MAIL_VIA?: string; RESEND_API_KEY?: string; MAIL_FROM?: string; DEV_MAIL?: string }

export const DEFAULT_FROM = 'Net worth planner <hello@kontoro.app>';

/** "Name <address>" (or a bare address) as its parts. */
export function parseFrom(s: string | undefined): { email: string; name?: string } {
  const m = /^\s*(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(s || DEFAULT_FROM);
  if (m) return m[1] ? { email: m[2], name: m[1].replace(/^"|"$/g, '') } : { email: m[2] };
  return { email: (s || '').trim() };
}

type Send = (m: Mail) => Promise<void>;

function viaCloudflare(env: MailEnv): Send | null {
  if (env.MAIL_VIA !== 'cloudflare' || !env.EMAIL) return null;
  const from = parseFrom(env.MAIL_FROM), binding = env.EMAIL;
  return async m => { await binding.send({ from, to: m.to, subject: m.subject, text: m.text, html: m.html }); };
}

function viaResend(env: MailEnv): Send | null {
  if (!env.RESEND_API_KEY) return null;
  return async m => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || DEFAULT_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html, tags: [{ name: 'kind', value: 'plan_code' }] }),
    });
    if (!res.ok) throw new Error(`resend ${res.status}`);
  };
}

/** How to send here, or null when sign-up is off: Cloudflare first (when switched on), then Resend. */
export function mailer(env: MailEnv): Send | null {
  const ways = [['cloudflare', viaCloudflare(env)], ['resend', viaResend(env)]].filter((w): w is [string, Send] => !!w[1]);
  if (ways.length) {
    return async m => {
      let last: unknown;
      for (const [name, send] of ways) {
        try { await send(m); return; } catch (e) { last = e; console.log(`mail via ${name} failed:`, e instanceof Error ? e.message : String(e)); }
      }
      throw last;
    };
  }
  if (env.DEV_MAIL === '1') return async m => { console.log(`DEV MAIL to ${m.to}: ${m.subject}`); };
  return null;
}
