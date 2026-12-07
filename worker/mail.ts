// Sending the sign-in codes: through Resend's API, from MAIL_FROM (an address of kontoro.app, the domain Kontoro
// already sends from). The key is the RESEND_API_KEY secret. Without it there is no sign-up (the page keeps saving in
// the browser only), except on a local server with DEV_MAIL=1 (in .dev.vars), where the code is written to the log.
import type { Mail } from './api';

export interface MailEnv { RESEND_API_KEY?: string; MAIL_FROM?: string; DEV_MAIL?: string }

export function mailer(env: MailEnv): ((m: Mail) => Promise<void>) | null {
  if (env.RESEND_API_KEY) {
    return async m => {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM || 'Net worth planner <hello@kontoro.app>', to: [m.to], subject: m.subject, text: m.text, html: m.html, tags: [{ name: 'kind', value: 'plan_code' }] }),
      });
      if (!res.ok) { console.log('mail failed', res.status); throw new Error(`resend ${res.status}`); }
    };
  }
  if (env.DEV_MAIL === '1') return async m => { console.log(`DEV MAIL to ${m.to}: ${m.subject}`); };
  return null;
}
