// The accounts on plan.kontoro.app (worker/api.ts) against a real SQLite database (Node's own, standing in for the
// Durable Object's): codes, sessions, the saved plan, limits and deleting an account.
import { beforeEach, describe, expect, it } from 'vitest';
import { CODE_TRIES, LIMITS, SESSION_DAYS, handleApi, migrate, sha256, type Ctx, type Mail, type Sql } from '../worker/api';
import { answerOk, humanCheck } from '../worker/human';

// (Node's built-in SQLite, taken from Node itself: the test runner's bundler doesn't know it, and the typecheck has no Node types)
const node = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process;
const { DatabaseSync } = node.getBuiltinModule('node:sqlite') as { DatabaseSync: new (p: string) => { prepare(q: string): { all(...b: unknown[]): unknown[] } } };
const ORIGIN = 'https://plan.kontoro.app';

function sqlite(): Sql {
  const db = new DatabaseSync(':memory:');
  // (like the Durable Object's, the statement runs at once)
  return { exec: <T>(q: string, ...b: unknown[]) => { const rows = db.prepare(q).all(...b) as T[]; return { toArray: () => rows }; } };
}

let c: Ctx, sent: Mail[], t: number, jar: string;
beforeEach(() => {
  sent = []; t = Date.UTC(2026, 11, 7); jar = '';
  c = { sql: sqlite(), now: () => t, send: async m => { sent.push(m); } };
  migrate(c.sql);
});

async function call(method: string, path: string, body?: unknown, h: Record<string, string> = {}) {
  const headers: Record<string, string> = { 'cf-connecting-ip': '1.2.3.4', ...h };
  if (method !== 'GET') headers.origin ??= ORIGIN;
  if (jar) headers.cookie = jar;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await handleApi(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), c);
  const sc = res.headers.get('set-cookie');
  if (sc) jar = /Max-Age=0/.test(sc) ? '' : sc.split(';')[0];
  return { status: res.status, body: await res.json() as Record<string, unknown>, cookie: sc };
}
const codeOf = (m: Mail) => /\b(\d{6})\b/.exec(m.subject)![1];
async function signIn(email = 'a@example.com') {
  await call('POST', '/api/code', { email });
  return call('POST', '/api/verify', { email, code: codeOf(sent[sent.length - 1]) });
}

describe('sign up and sign in with an email code', () => {
  it('signed out: mail on, no email', async () => {
    expect((await call('GET', '/api/me')).body).toEqual({ mail: true, email: null });
    c.send = null;
    expect((await call('GET', '/api/me')).body).toEqual({ mail: false, email: null });
    expect((await call('POST', '/api/code', { email: 'a@example.com' })).status).toBe(503);
  });

  it('a code by email, then a session cookie; the email is kept in lower case', async () => {
    const r = await call('POST', '/api/code', { email: ' A@Example.com ' });
    expect(r.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('a@example.com');
    expect(sent[0].text).toContain(codeOf(sent[0]));
    expect(sent[0].text).toContain('plan.kontoro.app');
    const v = await call('POST', '/api/verify', { email: 'a@example.com', code: codeOf(sent[0]) });
    expect(v.status).toBe(200);
    expect(v.body).toEqual({ email: 'a@example.com', isNew: true });
    expect(v.cookie).toMatch(/^__Host-plan=[\w-]{40,}; Path=\/; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
    expect((await call('GET', '/api/me')).body).toEqual({ mail: true, email: 'a@example.com' });
    // the token itself is never stored, only its hash
    const token = jar.split('=')[1];
    const rows = c.sql.exec<{ hash: string }>('SELECT hash FROM sessions').toArray();
    expect(rows).toEqual([{ hash: await sha256(token) }]);
    // signing in again later: the same account
    jar = '';
    expect((await signIn()).body).toEqual({ email: 'a@example.com', isNew: false });
  });

  it('a bad email is refused before any mail', async () => {
    for (const email of ['', 'nope', 'a@b', 'a b@c.de', 42]) expect((await call('POST', '/api/code', { email })).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it('wrong codes: 5 tries, then the code is gone', async () => {
    await call('POST', '/api/code', { email: 'a@example.com' });
    const right = codeOf(sent[0]), wrong = right === '000000' ? '111111' : '000000';
    for (let i = 1; i < CODE_TRIES; i++) {
      const r = await call('POST', '/api/verify', { email: 'a@example.com', code: wrong });
      expect(r.body).toEqual({ error: 'wrong', left: CODE_TRIES - i });
    }
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code: wrong })).body).toEqual({ error: 'expired', left: 0 });
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code: right })).body).toEqual({ error: 'expired' });
    expect(jar).toBe('');
  });

  it('a code works for 10 minutes, and once', async () => {
    await call('POST', '/api/code', { email: 'a@example.com' });
    t += 10 * 60_000 + 1;
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code: codeOf(sent[0]) })).body).toEqual({ error: 'expired' });
    await call('POST', '/api/code', { email: 'a@example.com' });
    const code = codeOf(sent[1]);
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code })).status).toBe(200);
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code })).body).toEqual({ error: 'expired' });
  });

  it('a new code replaces the one before', async () => {
    await call('POST', '/api/code', { email: 'a@example.com' });
    await call('POST', '/api/code', { email: 'a@example.com' });
    const [a, b] = sent.map(codeOf);
    if (a !== b) expect((await call('POST', '/api/verify', { email: 'a@example.com', code: a })).body.error).toBe('wrong');
    expect((await call('POST', '/api/verify', { email: 'a@example.com', code: b })).status).toBe(200);
  });

  const ask = (email: string, ip = '1.2.3.4', check?: string) => call('POST', '/api/code', { email, ...(check ? { check } : {}) }, { 'cf-connecting-ip': ip });
  /** Makes someone a person with an account, without using up any allowance. */
  const known = (email: string) => c.sql.exec('INSERT INTO users (email, created) VALUES (?, ?)', email, t);

  it('limits: 5 codes an hour to one email, 10 a day; an hour later, again', async () => {
    for (let i = 0; i < 5; i++) expect((await ask('a@example.com')).status).toBe(200);
    expect((await ask('a@example.com')).body).toEqual({ error: 'limit' });
    t += 3_600_001;
    known('a@example.com');
    for (let i = 0; i < 5; i++) expect((await ask('a@example.com')).status).toBe(200);
    t += 3_600_001;
    expect((await ask('a@example.com')).body).toEqual({ error: 'limit' });
  });

  it('20 codes an hour from one address, whoever they are for', async () => {
    for (let i = 0; i <= LIMITS.codeIp[0]; i++) known(`p${i}@example.com`);
    for (let i = 0; i < LIMITS.codeIp[0]; i++) expect((await ask(`p${i}@example.com`)).status).toBe(200);
    expect((await ask('p20@example.com')).body).toEqual({ error: 'limit' });
    expect((await ask('p20@example.com', '5.6.7.8')).status).toBe(200);
  });

  it('new emails: 5 a day from one address, and all of them together never use up the codes of people with an account', async () => {
    known('a@example.com');
    for (let i = 0; i < 5; i++) expect((await ask(`p${i}@example.com`)).status).toBe(200);
    expect((await ask('p5@example.com')).body).toEqual({ error: 'limit' });
    // a script with many addresses takes the rest of the strangers' day, and no more
    for (let i = 0; i < 100; i++) await ask(`q${i}@example.com`, `9.9.9.${i}`);
    expect(sent).toHaveLength(LIMITS.strangersDay[0]);
    expect((await ask('a@example.com')).status).toBe(200);
    // the next day, strangers too
    t += 86_400_001;
    expect((await ask('p5@example.com')).status).toBe(200);
  });

  it('both days together stay at 40 emails', () => expect(LIMITS.knownDay[0] + LIMITS.strangersDay[0]).toBe(40));

  it('the human check: the page gets its key; without a passed check, 5 codes a day in all', async () => {
    c.human = { siteKey: 'site', ok: async token => token === 'good' };
    expect((await call('GET', '/api/me')).body).toEqual({ mail: true, email: null, check: 'site' });
    for (let i = 0; i < 5; i++) expect((await ask(`p${i}@example.com`, `9.9.9.${i}`, i % 2 ? 'bad' : undefined)).status).toBe(200);
    expect((await ask('p5@example.com', '9.9.9.5')).body).toEqual({ error: 'human' });
    expect((await ask('p5@example.com', '9.9.9.5', 'bad')).body).toEqual({ error: 'human' });
    expect((await ask('p5@example.com', '9.9.9.5', 'good')).status).toBe(200);
  });

  it('Cloudflare’s answer counts only when it passed on this site; no secret, no check', () => {
    expect(answerOk({ success: true, hostname: 'plan.kontoro.app' }, 'plan.kontoro.app')).toBe(true);
    expect(answerOk({ success: true, hostname: 'evil.example' }, 'plan.kontoro.app')).toBe(false);
    expect(answerOk({ success: false, hostname: 'plan.kontoro.app' }, 'plan.kontoro.app')).toBe(false);
    expect(answerOk(null, 'plan.kontoro.app')).toBe(false);
    expect(humanCheck({ TURNSTILE_SITEKEY: 'k' })).toBe(null);
    expect(humanCheck({ TURNSTILE_SITEKEY: 'k', TURNSTILE_SECRET: 's' })!.siteKey).toBe('k');
  });

  it('the mail could not be sent: says so', async () => {
    c.send = async () => { throw new Error('down'); };
    expect((await call('POST', '/api/code', { email: 'a@example.com' })).status).toBe(502);
  });

  it('writes only from the page itself (Origin)', async () => {
    expect((await call('POST', '/api/code', { email: 'a@example.com' }, { origin: 'https://evil.example' })).status).toBe(403);
    await signIn();
    expect((await call('PUT', '/api/plan', { savedAt: 1, state: {} }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('DELETE', '/api/account', undefined, { origin: 'null' })).status).toBe(403);
  });

  it('sessions last 180 days from their last use; signing out ends one', async () => {
    await signIn();
    t += (SESSION_DAYS - 1) * 86_400_000;
    expect((await call('GET', '/api/me')).body.email).toBe('a@example.com');
    t += (SESSION_DAYS - 1) * 86_400_000; // used a day after its start: still fine 179 days after that
    expect((await call('GET', '/api/me')).body.email).toBe('a@example.com');
    t += (SESSION_DAYS + 1) * 86_400_000;
    expect((await call('GET', '/api/me')).body.email).toBe(null);
    await signIn();
    const kept = jar;
    await call('POST', '/api/signout');
    expect(jar).toBe('');
    jar = kept;
    expect((await call('GET', '/api/me')).body.email).toBe(null);
  });
});

describe('the plan in the account', () => {
  it('signed out: no plan', async () => {
    expect((await call('GET', '/api/plan')).status).toBe(401);
    expect((await call('PUT', '/api/plan', { savedAt: 1, state: {} })).status).toBe(401);
  });

  it('saved and read back; the track only when sent', async () => {
    await signIn();
    expect((await call('GET', '/api/plan')).body).toEqual({ state: null, track: null, savedAt: null });
    expect((await call('PUT', '/api/plan', { savedAt: 100, state: { inp: { salary: 1 } }, track: { track: [1] } })).body).toEqual({ savedAt: 100 });
    expect((await call('PUT', '/api/plan', { savedAt: 200, state: { inp: { salary: 2 } } })).status).toBe(200);
    expect((await call('GET', '/api/plan')).body).toEqual({ state: { inp: { salary: 2 } }, track: { track: [1] }, savedAt: 200 });
  });

  it('an older copy is refused (another device), unless it says to replace', async () => {
    await signIn();
    await call('PUT', '/api/plan', { savedAt: 200, state: { a: 1 } });
    expect((await call('PUT', '/api/plan', { savedAt: 150, state: { a: 2 } }))).toMatchObject({ status: 409, body: { error: 'newer', savedAt: 200 } });
    expect((await call('PUT', '/api/plan', { savedAt: 200, state: { a: 3 } })).status).toBe(200);
    expect((await call('PUT', '/api/plan', { savedAt: 150, state: { a: 4 }, replace: true })).status).toBe(200);
    expect((await call('GET', '/api/plan')).body).toMatchObject({ state: { a: 4 }, savedAt: 150 });
  });

  it('each account sees only its own plan', async () => {
    await signIn('a@example.com');
    await call('PUT', '/api/plan', { savedAt: 1, state: { who: 'a' } });
    jar = '';
    await signIn('b@example.com');
    expect((await call('GET', '/api/plan')).body.state).toBe(null);
  });

  it('too big or not a plan: refused', async () => {
    await signIn();
    expect((await call('PUT', '/api/plan', { savedAt: 1, state: 'x'.repeat(1_000_001) })).status).toBe(413);
    expect((await call('PUT', '/api/plan', { state: {} })).status).toBe(400);
    expect((await call('PUT', '/api/plan', [1, 2])).status).toBe(400);
  });

  it('deleting the account removes the plan, the sessions and the email', async () => {
    await signIn();
    await call('PUT', '/api/plan', { savedAt: 1, state: { a: 1 } });
    const kept = jar;
    expect((await call('DELETE', '/api/account')).status).toBe(200);
    expect(jar).toBe('');
    jar = kept;
    expect((await call('GET', '/api/plan')).status).toBe(401);
    for (const tb of ['users', 'sessions', 'plans', 'codes']) expect(c.sql.exec(`SELECT * FROM ${tb}`).toArray()).toEqual([]);
    // nor in the limits' counters
    expect(c.sql.exec<{ key: string }>('SELECT key FROM hits').toArray().filter(r => r.key.includes('@'))).toEqual([]);
  });
});

describe('what the page says', async () => {
  const { codeMessage, verifyMessage } = await import('../src/ui/account');
  it('after asking for a code', () => {
    expect(codeMessage('sent')).toBe('');
    expect(codeMessage('limit')).toMatch(/Too many codes/);
    expect(codeMessage('human')).toMatch(/person/);
    expect(codeMessage('offline')).toMatch(/connection/);
  });
  it('after a code that did not work', () => {
    expect(verifyMessage({ ok: false, error: 'wrong', left: 4 })).toBe("That code isn't right. 4 tries left.");
    expect(verifyMessage({ ok: false, error: 'wrong', left: 1 })).toBe("That code isn't right. 1 try left.");
    expect(verifyMessage({ ok: false, error: 'expired' })).toMatch(/Ask for a new one/);
  });
});
