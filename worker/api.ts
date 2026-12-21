// Accounts on plan.kontoro.app: sign up or sign in with an email code, and the saved plan kept in the account so it
// follows you to other devices. Everything here runs inside one Durable Object (plandb.ts), so each step sees the
// last one's writes. Pure apart from `Ctx` (the SQLite database, the clock, the mail): tested in tests/api.test.ts.
//
// Proving an email is yours: a 6-digit code by email, for 10 minutes and 5 tries. Then a session: a random token in
// an HttpOnly cookie, kept here only as its SHA-256, for 180 days from its last use. The plan: the same two parts
// the Claude account copy keeps (`state`: inputs, scenarios, settings; `track`: check-ins and saved plans), as the
// page sends them, with the save time that decides between copies. Nothing else about anyone is kept.

export interface Sql { exec<T = Record<string, unknown>>(query: string, ...binds: unknown[]): { toArray(): T[] } }
export interface Mail { to: string; subject: string; text: string; html: string }
export interface Ctx {
  sql: Sql;
  now: () => number;
  /** Sends an email; throws when it could not. null: no way to send email here (sign-up is off). */
  send: ((m: Mail) => Promise<void>) | null;
  /** The check that a person asks for a code (Cloudflare Turnstile, human.ts): its public key for the page, and
   * whether a token it gave is good. Missing: no check here. */
  human?: { siteKey: string; ok: (token: string, ip: string) => Promise<boolean> } | null;
}

export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;
export const SESSION_DAYS = 180;
export const COOKIE = '__Host-plan';
/** The most a saved part may hold (a plan with many scenarios and check-ins is well under 100 kB). */
export const MAX_PART = 1_000_000;
const HOUR = 3_600_000, DAY = 86_400_000;
/** [how many, in how many ms]. Emails go through the same Resend account as Kontoro (100 a day on its free plan):
 * this page keeps to 40 of them. People who have an account draw on `knownDay` and everyone else on `strangersDay`, so
 * strangers can never use up the codes of the people already in; one address gets `strangerIpDay` for new emails, one
 * email `codeEmailDay`. Without a passed human check (blocked, or a script): `uncheckedDay` in all, from those same. */
export const LIMITS = {
  codeEmail: [5, HOUR], codeEmailDay: [10, DAY], codeIp: [20, HOUR],
  knownDay: [25, DAY], strangersDay: [15, DAY], strangerIpDay: [5, DAY], uncheckedDay: [5, DAY],
  verifyEmail: [10, HOUR], verifyIp: [50, HOUR],
} as const;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
// (2^32 isn't a multiple of a million: some codes 0,02% likelier, which tells nobody anything)
const sixDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
export const normEmail = (e: unknown) => (typeof e === 'string' ? e.trim().toLowerCase() : '');

export function migrate(sql: Sql): void {
  sql.exec('CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, created INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, email TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS sessions_email ON sessions (email)');
  sql.exec('CREATE TABLE IF NOT EXISTS plans (email TEXT PRIMARY KEY, state TEXT, track TEXT, saved_at INTEGER NOT NULL, updated INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, at INTEGER NOT NULL)');
  sql.exec('CREATE INDEX IF NOT EXISTS hits_key ON hits (key, at)');
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const cookie = (token: string, maxAge: number) => `${COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

type Limit = readonly [key: string, max: readonly [number, number]];
/** Under every limit: counts this use on each key and says yes; over any: no, and nothing is counted. */
function allow(c: Ctx, limits: Limit[]): boolean {
  const t = c.now();
  for (const [key, [n, ms]] of limits) {
    if (c.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM hits WHERE key = ? AND at > ?', key, t - ms).toArray()[0].n >= n) return false;
  }
  for (const key of new Set(limits.map(l => l[0]))) c.sql.exec('INSERT INTO hits (key, at) VALUES (?, ?)', key, t);
  return true;
}

async function sessionEmail(req: Request, c: Ctx): Promise<{ email: string; hash: string } | null> {
  const m = /(?:^|;\s*)__Host-plan=([A-Za-z0-9_-]{20,})/.exec(req.headers.get('cookie') ?? '');
  if (!m) return null;
  const hash = await sha256(m[1]);
  const row = c.sql.exec<{ email: string; seen: number }>('SELECT email, seen FROM sessions WHERE hash = ?', hash).toArray()[0];
  if (!row) return null;
  const t = c.now();
  if (row.seen < t - SESSION_DAYS * DAY) { c.sql.exec('DELETE FROM sessions WHERE hash = ?', hash); return null; }
  if (row.seen < t - DAY) c.sql.exec('UPDATE sessions SET seen = ? WHERE hash = ?', t, hash);
  return { email: row.email, hash };
}

async function body(req: Request): Promise<Record<string, unknown> | null> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 2.5 * MAX_PART) return null;
  try { const b = await req.json(); return b && typeof b === 'object' && !Array.isArray(b) ? b as Record<string, unknown> : null; } catch { return null; }
}

export function codeMail(code: string, origin: string): Omit<Mail, 'to'> {
  const site = origin.replace(/^https?:\/\//, '');
  return {
    subject: `${code} is your sign-in code`,
    text: `Your code to sign in to the net worth planner at ${site}:\n\n${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email: nothing happens without the code.\n`,
    html: `<p>Your code to sign in to the net worth planner at ${site}:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email: nothing happens without the code.</p>`,
  };
}

/** Answers /api/*: me, code, verify, signout, plan (GET, PUT) and account (DELETE). */
export async function handleApi(req: Request, c: Ctx): Promise<Response> {
  const url = new URL(req.url), path = url.pathname, method = req.method;
  // Writes only from this page: a browser always sends Origin on them (and the cookie is SameSite=Lax too)
  if (method !== 'GET' && req.headers.get('origin') !== url.origin) return json({ error: 'origin' }, 403);
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';

  if (path === '/api/me' && method === 'GET') {
    const s = await sessionEmail(req, c);
    return json({ mail: !!c.send, email: s?.email ?? null, ...(c.human ? { check: c.human.siteKey } : {}) });
  }

  if (path === '/api/code' && method === 'POST') {
    if (!c.send) return json({ error: 'off' }, 503);
    const b = await body(req), email = normEmail(b?.email);
    if (!EMAIL_RE.test(email) || email.length > 254) return json({ error: 'email' }, 400);
    const token = typeof b?.check === 'string' ? b.check.slice(0, 2048) : '';
    const checked = !c.human || (token !== '' && await c.human.ok(token, ip));
    // (nothing awaited from here to the counting, so two requests at once can't both take the last one)
    c.sql.exec('DELETE FROM hits WHERE at < ?', c.now() - DAY);
    const known = c.sql.exec('SELECT 1 FROM users WHERE email = ?', email).toArray().length > 0;
    const limits: Limit[] = [[`code:${email}`, LIMITS.codeEmail], [`code:${email}`, LIMITS.codeEmailDay], [`code-ip:${ip}`, LIMITS.codeIp]];
    if (known) limits.push(['mails-known', LIMITS.knownDay]);
    else limits.push(['mails-strangers', LIMITS.strangersDay], [`stranger-ip:${ip}`, LIMITS.strangerIpDay]);
    if (!allow(c, checked ? limits : [...limits, ['mails-unchecked', LIMITS.uncheckedDay]])) return json({ error: checked ? 'limit' : 'human' }, 429);
    const code = sixDigits();
    c.sql.exec('INSERT OR REPLACE INTO codes (email, hash, expires, tries) VALUES (?, ?, ?, 0)', email, await sha256(`${email}:${code}`), c.now() + CODE_MINUTES * 60_000);
    try { await c.send({ to: email, ...codeMail(code, url.origin) }); } catch { return json({ error: 'mail' }, 502); }
    return json({ sent: true });
  }

  if (path === '/api/verify' && method === 'POST') {
    const b = await body(req), email = normEmail(b?.email), code = typeof b?.code === 'string' ? b.code.replace(/\s/g, '') : '';
    if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) return json({ error: 'wrong' }, 400);
    if (!allow(c, [[`verify:${email}`, LIMITS.verifyEmail], [`verify-ip:${ip}`, LIMITS.verifyIp]])) return json({ error: 'limit' }, 429);
    const row = c.sql.exec<{ hash: string; expires: number; tries: number }>('SELECT hash, expires, tries FROM codes WHERE email = ?', email).toArray()[0];
    if (!row || row.expires < c.now() || row.tries >= CODE_TRIES) { if (row) c.sql.exec('DELETE FROM codes WHERE email = ?', email); return json({ error: 'expired' }, 400); }
    if (await sha256(`${email}:${code}`) !== row.hash) {
      const left = CODE_TRIES - row.tries - 1;
      if (left <= 0) c.sql.exec('DELETE FROM codes WHERE email = ?', email);
      else c.sql.exec('UPDATE codes SET tries = tries + 1 WHERE email = ?', email);
      return json({ error: left <= 0 ? 'expired' : 'wrong', left }, 400);
    }
    c.sql.exec('DELETE FROM codes WHERE email = ?', email);
    const t = c.now(), isNew = !c.sql.exec('SELECT 1 FROM users WHERE email = ?', email).toArray().length;
    if (isNew) c.sql.exec('INSERT INTO users (email, created) VALUES (?, ?)', email, t);
    const token = randomToken();
    c.sql.exec('INSERT INTO sessions (hash, email, created, seen) VALUES (?, ?, ?, ?)', await sha256(token), email, t, t);
    return json({ email, isNew }, 200, { 'set-cookie': cookie(token, SESSION_DAYS * 86_400) });
  }

  if (path === '/api/signout' && method === 'POST') {
    const s = await sessionEmail(req, c);
    if (s) c.sql.exec('DELETE FROM sessions WHERE hash = ?', s.hash);
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }

  const s = await sessionEmail(req, c);
  if (!s) return json({ error: 'signin' }, 401);

  if (path === '/api/plan' && method === 'GET') {
    const row = c.sql.exec<{ state: string | null; track: string | null; saved_at: number }>('SELECT state, track, saved_at FROM plans WHERE email = ?', s.email).toArray()[0];
    const parse = (t: string | null) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
    return json(row ? { state: parse(row.state), track: parse(row.track), savedAt: row.saved_at } : { state: null, track: null, savedAt: null });
  }

  if (path === '/api/plan' && method === 'PUT') {
    const b = await body(req);
    const savedAt = b?.savedAt;
    if (!b || typeof savedAt !== 'number' || !Number.isFinite(savedAt)) return json({ error: 'bad' }, 400);
    const part = (k: 'state' | 'track') => (b[k] === undefined ? undefined : JSON.stringify(b[k]));
    const state = part('state'), track = part('track');
    if ((state?.length ?? 0) > MAX_PART || (track?.length ?? 0) > MAX_PART) return json({ error: 'size' }, 413);
    const row = c.sql.exec<{ saved_at: number }>('SELECT saved_at FROM plans WHERE email = ?', s.email).toArray()[0];
    // the newer copy wins: an older one (another device that had not caught up) is refused unless it says to replace
    if (row && row.saved_at > savedAt && b.replace !== true) return json({ error: 'newer', savedAt: row.saved_at }, 409);
    const t = c.now();
    if (!row) c.sql.exec('INSERT INTO plans (email, state, track, saved_at, updated) VALUES (?, ?, ?, ?, ?)', s.email, state ?? null, track ?? null, savedAt, t);
    else {
      if (state !== undefined) c.sql.exec('UPDATE plans SET state = ? WHERE email = ?', state, s.email);
      if (track !== undefined) c.sql.exec('UPDATE plans SET track = ? WHERE email = ?', track, s.email);
      c.sql.exec('UPDATE plans SET saved_at = ?, updated = ? WHERE email = ?', savedAt, t, s.email);
    }
    return json({ savedAt });
  }

  if (path === '/api/account' && method === 'DELETE') {
    for (const t of ['plans', 'sessions', 'codes', 'users']) c.sql.exec(`DELETE FROM ${t} WHERE email = ?`, s.email);
    // (the limits' counters name the email too)
    c.sql.exec('DELETE FROM hits WHERE key IN (?, ?)', `code:${s.email}`, `verify:${s.email}`);
    return json({ ok: true }, 200, { 'set-cookie': cookie('', 0) });
  }

  return json({ error: 'not found' }, 404);
}
