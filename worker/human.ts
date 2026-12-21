// The check that a person, not a script, asks for a sign-in code: Cloudflare Turnstile. Two secrets of the
// Worker: TURNSTILE_SITEKEY (the widget's public key) and TURNSTILE_SECRET. With either missing there is no check, and
// the page doesn't load it. docs/PUBLIC.md §1 (e).
import type { Ctx } from './api';

export interface HumanEnv { TURNSTILE_SITEKEY?: string; TURNSTILE_SECRET?: string; TURNSTILE_HOST?: string }

/** Cloudflare's answer about a token: passed, and made on this site. */
export function answerOk(r: { success?: boolean; hostname?: string } | null, host: string): boolean {
  return r?.success === true && r.hostname === host;
}

export function humanCheck(env: HumanEnv): Ctx['human'] {
  const { TURNSTILE_SITEKEY: siteKey, TURNSTILE_SECRET: secret } = env, host = env.TURNSTILE_HOST || 'plan.kontoro.app';
  if (!siteKey || !secret) return null;
  return {
    siteKey,
    ok: async (token, ip) => {
      const form = new FormData();
      form.append('secret', secret);
      form.append('response', token);
      form.append('remoteip', ip);
      try {
        const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
        return answerOk(await res.json() as { success?: boolean; hostname?: string }, host);
      } catch (e) { console.error('turnstile', (e as Error).message); return false; }
    },
  };
}
