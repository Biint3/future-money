// The check that a person, not a script, asks for a sign-in code: Cloudflare Turnstile, loaded only when the account
// dialog asks for an email, on a site whose server has it on (`/api/me` sends its public key). Usually invisible; a
// checkbox appears when Cloudflare wants one. If it can't load (blocked, offline) the code is asked for without it:
// the server keeps a small daily allowance for those (worker/api.ts).

interface Turnstile {
  render(el: HTMLElement, o: Record<string, unknown>): string | undefined;
  reset(id: string): void;
}
const api = () => (window as unknown as { turnstile?: Turnstile }).turnstile;
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** How long Send waits for the check when no checkbox is showing. */
const WAIT = 8000;
/** With a checkbox showing, the person has to see it and tick it. */
const WAIT_ASKED = 60_000;

let id: string | undefined, loading: Promise<boolean> | null = null;
let token = '', asked = false, failed = false;
let waiting: (() => void)[] = [];
const wake = () => { const w = waiting; waiting = []; for (const f of w) f(); };

function load(): Promise<boolean> {
  return loading ??= new Promise(res => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload = () => res(!!api());
    s.onerror = () => { loading = null; s.remove(); res(false); };
    document.head.append(s);
  });
}

/** Gets the check ready in `el`; `onAsk` when Cloudflare shows its checkbox. */
export async function prepareCheck(el: HTMLElement, key: string, onAsk: () => void): Promise<void> {
  if (id !== undefined) return;
  failed = false;
  const ok = await load(), t = api();
  if (id !== undefined) return;
  if (!ok || !t) { failed = true; wake(); return; }
  id = t.render(el, {
    sitekey: key, appearance: 'interaction-only', theme: 'auto', action: 'code',
    callback: (v: string) => { token = v; asked = false; wake(); },
    'expired-callback': () => { token = ''; },
    'error-callback': () => { token = ''; failed = true; wake(); return true; },
    'before-interactive-callback': () => { asked = true; onAsk(); },
    'after-interactive-callback': () => { asked = false; },
  });
  if (id === undefined) { failed = true; wake(); }
}

/** A token for one request (each works once), or '' when the check could not be done. */
export async function takeToken(): Promise<string> {
  const start = Date.now();
  while (!token && !failed && Date.now() - start < (asked ? WAIT_ASKED : WAIT)) {
    await new Promise<void>(res => { waiting.push(res); setTimeout(res, 250); });
  }
  const t = token;
  token = '';
  // ready for the next one ("Send a new code")
  if (id !== undefined && (t || failed)) { failed = false; api()?.reset(id); }
  return t;
}
