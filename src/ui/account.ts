// The accounts of plan.kontoro.app (worker/api.ts), as the page sees them: whether sign-up is on here, signing in
// with an email code, and the plan kept in the account. Only on a site that has the accounts; anywhere else (the
// Claude artifact, a file, the dev server) `probe` says null and the app saves as before. Messages pure (tested).

/** `check`: the public key of the human check, when the server has it on. */
export interface Me { mail: boolean; email: string | null; check: string | null }
export interface AccountPlan { state: Record<string, unknown> | null; track: Record<string, unknown> | null; savedAt: number | null }
export type PutResult = { ok: true } | { ok: false; newer: number } | { ok: false; signedOut: true };

const TIMEOUT = 10_000;
async function call(method: string, path: string, body?: unknown, ms = TIMEOUT): Promise<{ status: number; data: Record<string, unknown> }> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(path, {
      method, credentials: 'same-origin', signal: ctl.signal,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!(res.headers.get('content-type') ?? '').includes('application/json')) throw new Error('not the accounts');
    return { status: res.status, data: await res.json() as Record<string, unknown> };
  } finally { clearTimeout(t); }
}

/** The human check's key from the last `probe`. */
export let checkKey: string | null = null;

/** Whether this site has accounts, and who is signed in; null when it has none (or can't be reached). */
export async function probe(): Promise<Me | null> {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await call('GET', '/api/me', undefined, 5000);
    if (r.status !== 200 || typeof r.data.mail !== 'boolean') return null;
    checkKey = typeof r.data.check === 'string' ? r.data.check : null;
    return { mail: r.data.mail, email: typeof r.data.email === 'string' ? r.data.email : null, check: checkKey };
  } catch { return null; }
}

export type CodeAnswer = 'sent' | 'email' | 'limit' | 'human' | 'mail' | 'off' | 'offline';
export async function sendCode(email: string, check = ''): Promise<CodeAnswer> {
  try {
    const r = await call('POST', '/api/code', check ? { email, check } : { email }, 20_000);
    if (r.status === 200) return 'sent';
    const e = r.data.error;
    return e === 'email' || e === 'limit' || e === 'human' || e === 'mail' || e === 'off' ? e : 'mail';
  } catch { return 'offline'; }
}

export type VerifyAnswer = { ok: true; email: string; isNew: boolean } | { ok: false; error: 'wrong' | 'expired' | 'limit' | 'offline'; left?: number };
export async function verify(email: string, code: string): Promise<VerifyAnswer> {
  try {
    const r = await call('POST', '/api/verify', { email, code });
    if (r.status === 200 && typeof r.data.email === 'string') return { ok: true, email: r.data.email, isNew: r.data.isNew === true };
    const e = r.data.error;
    return { ok: false, error: e === 'expired' || e === 'limit' ? e : 'wrong', left: typeof r.data.left === 'number' ? r.data.left : undefined };
  } catch { return { ok: false, error: 'offline' }; }
}

export async function signOut(): Promise<boolean> {
  try { return (await call('POST', '/api/signout')).status === 200; } catch { return false; }
}
export async function deleteAccount(): Promise<boolean> {
  try { return (await call('DELETE', '/api/account')).status === 200; } catch { return false; }
}

/** The plan in the account; null when signed out. Throws when it can't be reached. */
export async function getPlan(): Promise<AccountPlan | null> {
  const r = await call('GET', '/api/plan');
  if (r.status === 401) return null;
  if (r.status !== 200) throw new Error(`plan ${r.status}`);
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null);
  return { state: obj(r.data.state), track: obj(r.data.track), savedAt: typeof r.data.savedAt === 'number' ? r.data.savedAt : null };
}

/** Saves the plan (the track only when given). `replace`: even over a newer copy (the person chose this one). */
export async function putPlan(state: unknown, track: unknown, savedAt: number, replace = false): Promise<PutResult> {
  const r = await call('PUT', '/api/plan', { state, track, savedAt, ...(replace ? { replace } : {}) });
  if (r.status === 200) return { ok: true };
  if (r.status === 409 && typeof r.data.savedAt === 'number') return { ok: false, newer: r.data.savedAt };
  if (r.status === 401) return { ok: false, signedOut: true };
  throw new Error(`plan ${r.status}`);
}

/** What to tell the person after asking for a code. */
export function codeMessage(a: CodeAnswer): string {
  return {
    sent: '',
    email: 'That doesn\'t look like an email address.',
    limit: 'Too many codes asked for just now. Wait a while, or use the last code you got.',
    human: 'We could not check that you are a person. Turn off anything that blocks challenges.cloudflare.com for this page, or try another browser, and send again.',
    mail: 'The email could not be sent just now. Try again in a minute.',
    off: 'Signing up is not available right now.',
    offline: 'Could not reach the server. Check your connection and try again.',
  }[a];
}
/** What to tell the person after a code that didn't work. */
export function verifyMessage(a: Exclude<VerifyAnswer, { ok: true }>): string {
  if (a.error === 'wrong') return a.left ? `That code isn't right. ${a.left} ${a.left === 1 ? 'try' : 'tries'} left.` : 'That code isn\'t right.';
  if (a.error === 'expired') return 'That code has expired or was used up. Ask for a new one.';
  if (a.error === 'limit') return 'Too many tries just now. Wait a while and ask for a new code.';
  return 'Could not reach the server. Check your connection and try again.';
}
