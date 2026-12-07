// How the sign-in codes are sent (worker/mail.ts): Cloudflare's Email Service when switched on, Resend as the
// fallback, nothing (sign-up off) without either.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mailer, parseFrom, type SendEmail } from '../worker/mail';

const m = { to: 'a@example.com', subject: '123456 is your sign-in code', text: 't', html: 'h' };
const binding = (fail = false) => {
  const sent: unknown[] = [];
  const b: SendEmail = { send: async x => { if (fail) throw new Error('E_SENDER_NOT_VERIFIED'); sent.push(x); return { messageId: '1' }; } };
  return { b, sent };
};
afterEach(() => { vi.unstubAllGlobals(); vi.spyOn(console, 'log').mockRestore(); });

describe('sending the sign-in codes', () => {
  it('the sender: name and address', () => {
    expect(parseFrom('Net worth planner <hello@kontoro.app>')).toEqual({ email: 'hello@kontoro.app', name: 'Net worth planner' });
    expect(parseFrom('"Plan" <plan@kontoro.app>')).toEqual({ email: 'plan@kontoro.app', name: 'Plan' });
    expect(parseFrom('<plan@kontoro.app>')).toEqual({ email: 'plan@kontoro.app' });
    expect(parseFrom('plan@kontoro.app')).toEqual({ email: 'plan@kontoro.app' });
    expect(parseFrom(undefined)).toEqual({ email: 'hello@kontoro.app', name: 'Net worth planner' });
  });

  it('nothing to send with: sign-up off (or the log, locally)', () => {
    expect(mailer({})).toBe(null);
    // the binding alone is not enough: Cloudflare is used only once switched on
    expect(mailer({ EMAIL: binding().b })).toBe(null);
    expect(mailer({ DEV_MAIL: '1' })).not.toBe(null);
  });

  it('Cloudflare when switched on, with the sender as its parts', async () => {
    const { b, sent } = binding();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await mailer({ EMAIL: b, MAIL_VIA: 'cloudflare', RESEND_API_KEY: 'k', MAIL_FROM: 'Net worth planner <hello@kontoro.app>' })!(m);
    expect(sent).toEqual([{ from: { email: 'hello@kontoro.app', name: 'Net worth planner' }, to: 'a@example.com', subject: m.subject, text: 't', html: 'h' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('Cloudflare fails: Resend sends it instead', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    await mailer({ EMAIL: binding(true).b, MAIL_VIA: 'cloudflare', RESEND_API_KEY: 'k' })!(m);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('every way fails: the send fails (the page says the email could not be sent)', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await expect(mailer({ EMAIL: binding(true).b, MAIL_VIA: 'cloudflare' })!(m)).rejects.toThrow('E_SENDER_NOT_VERIFIED');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    await expect(mailer({ RESEND_API_KEY: 'k' })!(m)).rejects.toThrow('resend 500');
  });
});
