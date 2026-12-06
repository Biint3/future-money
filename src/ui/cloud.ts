// Cloud copy of the saved state, private to the signed-in Claude account (the email it signs in
// with), when the page runs as a claude.ai artifact with the `db` and `user` capabilities. Anywhere
// else (local file, dev server, signed out) the app keeps working on the browser copy alone.
//
// Storage: data/users/<id>/state (inputs, scenarios and settings) and data/users/<id>/track (check-ins and
// saved plans). Nobody else can read that subtree, the artifact's owner included.
import { newerCopy } from './tracking';
import { S, adopt, sanitizeSaved, saveListeners, savedPart, type Saved } from './state';

export type CloudState = 'local' | 'connecting' | 'synced' | 'saving' | 'error' | 'signedOut';
export interface CloudStatus { state: CloudState; email: string | null; at: number | null }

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

const statePart = (s: Saved) => ({ v: 1, savedAt: s.savedAt, cur: s.cur, real: s.real, inp: s.inp, scen: s.scen });
const trackPart = (s: Saved) => ({ v: 1, savedAt: s.savedAt, track: s.track });

export class Cloud {
  status: CloudStatus = { state: 'connecting', email: null, at: null };
  private stateRef: DocRef | null = null;
  private trackRef: DocRef | null = null;
  private writtenTrack = '';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing = false;
  private again = false;
  private starting = false;

  /** onStatus: redraw the status line; onAdopt: the cloud copy replaced the state, redraw everything. */
  constructor(private onStatus: (s: CloudStatus) => void, private onAdopt: () => void) {}

  private set(state: CloudState, extra: Partial<CloudStatus> = {}): void {
    this.status = { ...this.status, state, ...extra };
    this.onStatus(this.status);
  }

  async start(): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    this.set('connecting');
    try {
      const use = await claudeUse();
      if (!use) { this.set('local'); return; }
      const [db, user] = await Promise.all([use('db'), use('user')]) as [Db | null, UserNs | null];
      if (!db || !user) { this.set('local'); return; }
      const me = await user.me();
      if (!me.id) { this.set('signedOut'); return; }
      this.stateRef = db.doc(`data/users/${me.id}/state`);
      this.trackRef = db.doc(`data/users/${me.id}/track`);
      this.status.email = me.email;
      const [st, tr] = await withTimeout(Promise.all([this.stateRef.get(), this.trackRef.get()]));
      const cs = st.exists ? st.data() : undefined, ct = tr.exists ? tr.data() : undefined;
      const cloudAt = cs && typeof cs.savedAt === 'number' ? cs.savedAt : null;
      const pick = newerCopy(S.savedAt, cloudAt);
      if (pick === 'cloud' && cs) {
        adopt(sanitizeSaved({ ...cs, track: ct?.track }));
        this.remember();
        this.onAdopt();
        this.set('synced', { at: S.savedAt });
      } else if (pick === 'same') {
        this.remember();
        this.set('synced', { at: S.savedAt });
      } else {
        await this.flush();
      }
    } catch {
      this.stateRef = this.trackRef = null;
      this.set('error');
    } finally {
      this.starting = false;
      saveListeners.add(this.onSave);
    }
  }

  /** After a failed start, the next change tries to connect again. Set-valued, so added once. */
  private onSave = (): void => {
    if (this.stateRef) this.schedule();
    else if (this.status.state === 'error') void this.start();
  };

  /** What the cloud now holds, so unchanged parts are not written again. */
  private remember(): void {
    this.writtenTrack = JSON.stringify(S.track);
  }

  /** Coalesces a burst of changes into one write per pause. */
  private schedule(): void {
    if (!this.stateRef) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, 1200);
  }

  /** Writes what changed, one write at a time. */
  async flush(): Promise<void> {
    if (!this.stateRef || !this.trackRef) return;
    if (this.writing) { this.again = true; return; }
    this.writing = true; this.set('saving');
    try {
      const s = savedPart(), trackKey = JSON.stringify(s.track);
      // The track (often unchanged) only when it changed, and first: the state document carries the
      // save time that decides between copies, so it is written last, on every flush after a change.
      if (trackKey !== this.writtenTrack) { await withTimeout(this.trackRef.set(trackPart(s))); this.writtenTrack = trackKey; }
      await withTimeout(this.stateRef.set(statePart(s)));
      this.set('synced', { at: s.savedAt });
    } catch {
      this.set('error');
    } finally {
      this.writing = false;
      if (this.again) { this.again = false; void this.flush(); }
    }
  }
}
