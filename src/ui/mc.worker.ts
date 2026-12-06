// Web Worker: runs the Monte Carlo off the main thread and posts progress and the summary.
import { McAccumulator, type Inputs } from '../engine';
import type { McRequest, McResponse } from './mc';
import { otherRule } from './stopWork';

const post = (m: McResponse) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<McRequest>) => {
  const { id, inputs, runs, alt } = e.data;
  const t0 = performance.now();
  const acc = new McAccumulator(inputs as Inputs, runs);
  for (let i = 0; i < runs; i++) {
    acc.add(i + 1);
    if ((i + 1) % 100 === 0 && i + 1 < runs) post({ id, type: 'progress', done: i + 1, runs });
  }
  post({ id, type: 'done', summary: acc.summary(), ms: performance.now() - t0 });
  // the other retirement spending rule, for "with guardrails X% (Y% without)"
  if (!alt) return;
  const other = new McAccumulator(otherRule(inputs as Inputs), runs);
  for (let i = 0; i < runs; i++) other.add(i + 1);
  post({ id, type: 'alt', pLasts: other.summary().pLasts });
};
