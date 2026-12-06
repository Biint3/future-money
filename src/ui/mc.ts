// Runs the Monte Carlo in a Web Worker so the page stays responsive. A new request replaces
// any run in progress. If workers are unavailable (e.g. a sandbox blocks them), the runs are
// done on the main thread in small chunks between frames instead.
import { McAccumulator, MC_RUNS, type Inputs, type McSummary } from '../engine';
import McWorker from './mc.worker?worker&inline';
import { otherRule } from './stopWork';

/** `alt`: also run the other retirement spending rule (not needed for plans simulated in the background). */
export interface McRequest { id: number; inputs: Inputs; runs: number; alt: boolean }
export type McResponse =
  | { id: number; type: 'progress'; done: number; runs: number }
  | { id: number; type: 'done'; summary: McSummary; ms: number }
  /** The chance the money lasts with the other retirement spending rule, for the guardrails note. */
  | { id: number; type: 'alt'; pLasts: number };

export interface McCallbacks {
  progress: (done: number, runs: number) => void;
  done: (summary: McSummary, ms: number, where: 'worker' | 'main thread') => void;
  alt?: (pLasts: number) => void;
}

const CHUNK = 25; // runs per main-thread slice (~6 ms)

export class McRunner {
  private worker: Worker | null = null;
  private workerOk = typeof Worker !== 'undefined';
  private busy = false;
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private cb: McCallbacks, private runs = MC_RUNS, private debounceMs = 150) {}
  /** Whether a run also does the other spending rule: only when someone listens for it. */
  private get alt(): boolean { return !!this.cb.alt; }

  /** Schedules a run for these inputs, replacing any pending or running one. */
  request(inputs: Inputs): void {
    clearTimeout(this.timer);
    const id = ++this.seq;
    const snapshot: Inputs = { ...inputs };
    this.timer = setTimeout(() => this.start(id, snapshot), this.debounceMs);
  }

  /** Drops any pending or running run: its results are ignored (a cached result is shown instead). */
  cancel(): void {
    clearTimeout(this.timer);
    ++this.seq;
  }

  private start(id: number, inputs: Inputs): void {
    this.lastInputs = inputs;
    if (this.workerOk) {
      try {
        if (this.busy) { this.worker?.terminate(); this.worker = null; } // drop the stale run
        if (!this.worker) this.worker = this.spawn();
        this.busy = true;
        this.worker.postMessage({ id, inputs, runs: this.runs, alt: this.alt } satisfies McRequest);
        return;
      } catch {
        this.workerOk = false; this.worker = null;
      }
    }
    this.runOnMain(id, inputs);
  }

  private spawn(): Worker {
    const w = new McWorker();
    w.onmessage = (e: MessageEvent<McResponse>) => {
      const m = e.data;
      if (m.id !== this.seq) return;
      if (m.type === 'progress') this.cb.progress(m.done, m.runs);
      else if (m.type === 'done') { if (!this.alt) this.busy = false; this.cb.done(m.summary, m.ms, 'worker'); }
      else { this.busy = false; this.cb.alt?.(m.pLasts); }
    };
    w.onerror = ev => {
      // Blocked or failed worker: fall back to the main thread for this and later runs.
      ev.preventDefault();
      this.workerOk = false; this.busy = false; w.terminate(); this.worker = null;
      if (this.lastInputs) this.runOnMain(this.seq, this.lastInputs);
    };
    return w;
  }

  private lastInputs: Inputs | null = null;

  private runOnMain(id: number, inputs: Inputs): void {
    const acc = new McAccumulator(inputs, this.runs), t0 = performance.now();
    const step = () => {
      if (id !== this.seq) return; // superseded
      const end = Math.min(this.runs, acc.count + CHUNK);
      while (acc.count < end) acc.add(acc.count + 1);
      if (acc.count < this.runs) { this.cb.progress(acc.count, this.runs); setTimeout(step, 0); }
      else { this.cb.done(acc.summary(), performance.now() - t0, 'main thread'); if (this.alt) setTimeout(alt, 0); }
    };
    // then the other spending rule, in the same slices
    const other = new McAccumulator(otherRule(inputs), this.runs);
    const alt = () => {
      if (id !== this.seq) return;
      const end = Math.min(this.runs, other.count + CHUNK);
      while (other.count < end) other.add(other.count + 1);
      if (other.count < this.runs) setTimeout(alt, 0);
      else this.cb.alt?.(other.summary().pLasts);
    };
    step();
  }
}
