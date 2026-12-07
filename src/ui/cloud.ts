// The account copy of the saved state, next to the browser copy. Two kinds of account:
// - on plan.kontoro.app, the site's own accounts (account.ts, worker/api.ts): sign up or sign in with an email code;
// - in Claude, the signed-in Claude account, when the page runs as a claude.ai artifact with the `db` and `user`
//   capabilities: data/users/<id>/state (inputs, scenarios and settings) and data/users/<id>/track (check-ins and
//   saved plans). Nobody else can read that subtree, the artifact's owner included.
// Anywhere else (a local file, the dev server) the app keeps working on the browser copy alone.
import { getPlan, probe, putPlan } from './account';
import { newerCopy } from './tracking';
import { S, adopt, pushHistory, sanitizeSaved, saveListeners, savedPart, type Saved } from './state';

export type CloudState = 'local' | 'connecting' | 'synced' | 'saving' | 'error' | 'signedOut';
/** `via`: which account (the site's own, or Claude's); `email`: the site account's (Claude's is never kept). */
export interface CloudStatus { state: CloudState; via: 'site' | 'claude' | null; email: string | null; at: number | null }

interface DocRef { get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>; set(d: Record<string, unknown>): Promise<void> }
interface Db { doc(path: string): DocRef }
interface UserNs { me(): Promise<{ id: string | null; email: string | null }> }
type Use = (name: string) => Promise<unknown>;

const TIMEOUT = 10_000;
const withTimeout = <T>(p: Promise<T>, ms = TIMEOUT): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** window.claude.use, once the host has put it there (it may arrive after this script starts). */
export async function claudeUse(waitMs = 3000): Promise<Use | null> {
  const get = () => {
    const c = (window as unknown as { claude?: { use?: Use } }).claude;
    return c && typeof c.use === 'function' ? c.use.bind(c) : null;
  };
  for (let t = 0; t <= waitMs; t += 250) {
    const u = get();
    if (u) return u;
    await new Promise(r => setTimeout(r, 250));
  }
  return null;
}

export const statePart = (s: Saved) => ({ v: 1, savedAt: s.savedAt, cur: s.cur, real: s.real, inp: s.inp, scen: s.scen });
export const trackPart = (s: Saved) => ({ v: 1, savedAt: s.savedAt, track: s.track });

/** An account copy: read whole, written as the state and (when it changed) the track. */
interface Remote {
  load(): Promise<{ state: Record<string, unknown> | null; track: Record<string, unknown> | null }>;
  /** 'newer': the account holds a newer copy (another device), so this one is not written. */
  save(s: Saved, trackChanged: boolean, replace: boolean): Promise<'ok' | 'newer' | 'signedOut'>;
}

function claudeRemote(db: Db, id: string): Remote {
  const stateRef = db.doc(`data/users/${id}/state`), trackRef = db.doc(`data/users/${id}/track`);
  return {
    async load() {
      const [st, tr] = await withTimeout(Promise.all([stateRef.get(), trackRef.get()]));
      return { state: st.exists ? st.data() ?? null : null, track: tr.exists ? tr.data() ?? null : null };
    },
    async save(s, trackChanged) {
      // The track (often unchanged) only when it changed, and first: the state document carries the
      // save time that decides between copies, so it is written last, on every flush after a change.
      if (trackChanged) await withTimeout(trackRef.set(trackPart(s)));
      await withTimeout(stateRef.set(statePart(s)));
      return 'ok';
    },
  };
}

const siteRemote: Remote = {
  async load() {
    const p = await getPlan();
    if (!p) throw new Error('signed out');
    return { state: p.state, track: p.track };
  },
  async save(s, trackChanged, replace) {
    const r = await putPlan(statePart(s), trackChanged ? trackPart(s) : undefined, s.savedAt, replace);
    return r.ok ? 'ok' : 'newer' in r ? 'newer' : 'signedOut';
  },
};

/** At sign-in, when the account and this browser hold different plans: which one to keep. */
export type Choose = (accountSavedAt: number) => Promise<'account' | 'browser'>;

export class Cloud {
  status: CloudStatus = { state: 'connecting', via: null, email: null, at: null };
  private remote: Remote | null = null;
  private writtenTrack = '';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing = false;
  private again = false;
  private starting = false;
  private replaceNext = false;

  /** onStatus: redraw the status line; onAdopt: the account copy replaced the state, redraw everything. */
  constructor(private onStatus: (s: CloudStatus) => void, private onAdopt: () => void) {
    saveListeners.add(this.onSave);
    // back to this tab: another device may have saved since
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void this.pull(); });
  }

  private set(state: CloudState, extra: Partial<CloudStatus> = {}): void {
    this.status = { ...this.status, state, ...extra };
    this.onStatus(this.status);
  }

  async start(): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    this.set('connecting');
    try {
      const me = await probe();
      if (me) {
        if (!me.email) { this.set(me.mail ? 'signedOut' : 'local', { via: me.mail ? 'site' : null }); return; }
        this.remote = siteRemote;
        this.status.via = 'site'; this.status.email = me.email;
        await this.sync();
        return;
      }
      const use = await claudeUse();
      if (!use) { this.set('local'); return; }
      const [db, user] = await Promise.all([use('db'), use('user')]) as [Db | null, UserNs | null];
      if (!db || !user) { this.set('local'); return; }
      const who = await user.me();
      if (!who.id) { this.set('signedOut', { via: 'claude' }); return; }
      this.remote = claudeRemote(db, who.id);
      this.status.via = 'claude';
      await this.sync();
    } catch {
      this.remote = null;
      this.set('error');
    } finally {
      this.starting = false;
    }
  }

  /** The newer of the two copies wins: the account's is taken, or this browser's written. */
  private async sync(): Promise<void> {
    const { state: cs, track: ct } = await this.remote!.load();
    const cloudAt = cs && typeof cs.savedAt === 'number' ? cs.savedAt : null;
    const pick = newerCopy(S.savedAt, cloudAt);
    if (pick === 'cloud' && cs) this.take(cs, ct);
    else if (pick === 'same') { this.remember(); this.set('synced', { at: S.savedAt }); }
    else await this.flush();
  }

  private take(cs: Record<string, unknown>, ct: Record<string, unknown> | null): void {
    adopt(sanitizeSaved({ ...cs, track: ct?.track }));
    this.remember();
    this.onAdopt();
    this.set('synced', { at: S.savedAt });
  }

  /**
   * Just signed in to the site's account. An empty account gets this browser's plan; an untouched browser (only the
   * example figures) takes the account's; when both hold a plan of their own, `choose` asks which to keep.
   */
  async signedIn(email: string, choose: Choose): Promise<void> {
    this.remote = siteRemote;
    this.status.via = 'site'; this.status.email = email;
    this.set('connecting');
    try {
      const { state: cs, track: ct } = await siteRemote.load();
      const cloudAt = cs && typeof cs.savedAt === 'number' ? cs.savedAt : null;
      if (!cs || cloudAt === null) { this.replaceNext = true; await this.flush(); return; }
      if (S.savedAt === 0 || cloudAt === S.savedAt) { this.take(cs, ct); return; }
      // (taking the account's: Undo brings this browser's plan and check-ins back)
      if (await choose(cloudAt) === 'account') { pushHistory("taking your account's plan", false, true); this.take(cs, ct); }
      else { this.replaceNext = true; this.writtenTrack = ''; await this.flush(); }
    } catch {
      this.set('error');
    }
  }

  /** Signed out of (or deleted) the site's account: this browser keeps its copy. */
  signedOut(): void {
    this.remote = null;
    if (this.timer) clearTimeout(this.timer);
    this.set('signedOut', { via: 'site', email: null, at: null });
  }

  /** Takes the account's copy when it is newer than this browser's (another device saved). */
  private async pull(): Promise<void> {
    if (!this.remote || this.writing || this.starting || this.timer) return;
    try {
      const { state: cs, track: ct } = await this.remote.load();
      const cloudAt = cs && typeof cs.savedAt === 'number' ? cs.savedAt : null;
      if (cs && newerCopy(S.savedAt, cloudAt) === 'cloud') this.take(cs, ct);
    } catch { /* offline: the next change tries again */ }
  }

  /** After a failed start, the next change tries to connect again. Set-valued, so added once. */
  private onSave = (): void => {
    if (this.remote) this.schedule();
    else if (this.status.state === 'error') void this.start();
  };

  /** What the account now holds, so unchanged parts are not written again. */
  private remember(): void {
    this.writtenTrack = JSON.stringify(S.track);
  }

  /** Coalesces a burst of changes into one write per pause. */
  private schedule(): void {
    if (!this.remote) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 1200);
  }

  /** Writes what changed, one write at a time. */
  async flush(): Promise<void> {
    if (!this.remote) return;
    if (this.writing) { this.again = true; return; }
    this.writing = true; this.set('saving');
    try {
      const s = savedPart(), trackKey = JSON.stringify(s.track), replace = this.replaceNext;
      const r = await this.remote.save(s, trackKey !== this.writtenTrack, replace);
      if (r === 'signedOut') { this.signedOut(); return; }
      if (r === 'newer') {
        // another device saved later: its copy wins, as on loading
        const { state: cs, track: ct } = await this.remote.load();
        if (cs) this.take(cs, ct);
        return;
      }
      this.replaceNext = false;
      this.writtenTrack = trackKey;
      this.set('synced', { at: s.savedAt });
    } catch {
      this.set('error');
    } finally {
      this.writing = false;
      if (this.again) { this.again = false; void this.flush(); }
    }
  }
}
