// Prefill inputs from a spreadsheet: find labelled values ("Salary", "Inflation", "Bank", …) in the
// sheets of an .xlsx and map them to input fields. A label's value is the first number to its right
// in the same row (a timeline row's first year is today's balance), else the number just below it.
// Pure: no DOM, unit-tested. The user confirms each value before it is applied.
import type { Inputs } from '../engine';
import type { Sheet } from './xlsx';
import { refName } from './xlsx';

type Kind = 'money' | 'pct' | 'int';
interface Rule { key: keyof Inputs; kind: Kind; re: RegExp; not?: RegExp }

// Order matters: the more specific labels first ("pension return" before "pension").
const RULES: Rule[] = [
  { key: 'penReturn', kind: 'pct', re: /pension.*(return|yield|interest|growth rate)|return.*pension/ },
  { key: 'eqReturn', kind: 'pct', re: /(fund|stock|equit|invest|ask|market|portfolio).*(return|yield)|return.*(fund|stock|invest)|^return/ },
  { key: 'cashRate', kind: 'pct', re: /(cash|bank).*(interest|rate)|interest.*(cash|bank)/ },
  { key: 'salaryGrowth', kind: 'pct', re: /(salary|wage|income|pay).*(growth|increase|raise)|^raise/ },
  { key: 'investGrowth', kind: 'pct', re: /(deposit|invest|saving).*(growth|increase)/ },
  { key: 'inflation', kind: 'pct', re: /inflation/ },
  { key: 'retireAge', kind: 'int', re: /retire.*age|age.*retire/ },
  { key: 'yearly', kind: 'money', re: /(yearly|annual|per year).*(expense|cost|spend)|(expense|cost|spend).*(yearly|annual|per year)/ },
  { key: 'living', kind: 'money', re: /expense|living|spending|monthly cost/ },
  { key: 'invest', kind: 'money', re: /deposit|invest|saving per month|monthly saving/, not: /pension/ },
  { key: 'salary', kind: 'money', re: /salary|wage|gross income|^income$/, not: /\bnet\b|after/ },
  { key: 'cash', kind: 'money', re: /^(bank|cash|savings account|bank account)\b/ },
  { key: 'ask', kind: 'money', re: /^(fund|ask|aktiesparekonto|share savings|index fund)/ },
  { key: 'depot', kind: 'money', re: /frie midler|free (investment )?account|investment account|depot|brokerage/ },
  { key: 'pension', kind: 'money', re: /^pension/, not: /contribution|deposit|monthly|payout|age|own|employer/ },
];

export interface Found {
  key: keyof Inputs;
  /** In the engine's units: DKK, a decimal rate or whole years. */
  value: number;
  /** The number as it is in the sheet. */
  raw: number;
  sheet: string; ref: string; label: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[_:()[\]€$%*]/g, ' ').replace(/\s+/g, ' ').trim();

/** The number belonging to the label at (r, c): to its right in the row, else just below. */
function valueFor(s: Sheet, r: number, c: number): [number, number, number] | null {
  for (let cc = c + 1; cc <= c + 4 && cc < s.cols; cc++) {
    const v = s.cells.get(`${r},${cc}`);
    if (typeof v === 'number') return [v, r, cc];
    if (typeof v === 'string' && norm(v)) break; // another label before any number
  }
  for (let rr = r + 1; rr <= r + 2 && rr < s.rows; rr++) {
    const v = s.cells.get(`${rr},${c}`);
    if (typeof v === 'number') return [v, rr, c];
    if (typeof v === 'string') break;
  }
  return null;
}

/**
 * Inputs found in the sheets. Amounts are in `currencyDkk` kroner per sheet unit (1 for DKK, the
 * €-rate for €). Rates above 1 are read as percentages (3 → 0,03). Sheets whose name mentions
 * "future" or "input" are searched first; the first match of each input wins.
 */
export function findInputs(sheets: Sheet[], currencyDkk: number): Found[] {
  const order = [...sheets].sort((a, b) => Number(/future|input|assum/i.test(b.name)) - Number(/future|input|assum/i.test(a.name)));
  const out = new Map<keyof Inputs, Found>();
  for (const s of order) {
    const labels = [...s.cells].filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length <= 60)
      .map(([k, v]) => { const [r, c] = k.split(',').map(Number); return { r, c, text: v, n: norm(v) }; })
      .sort((a, b) => a.r - b.r || a.c - b.c);
    for (const l of labels) {
      if (/\btax\b|skat/.test(l.n)) continue;
      const rule = RULES.find(x => x.re.test(l.n) && !x.not?.test(l.n));
      if (!rule || out.has(rule.key)) continue;
      const hit = valueFor(s, l.r, l.c);
      if (!hit) continue;
      const [raw, rr, cc] = hit;
      let value = raw;
      if (rule.kind === 'pct') value = Math.abs(raw) > 1 ? raw / 100 : raw;
      else if (rule.kind === 'int') value = Math.round(raw);
      else {
        value = raw * currencyDkk;
        const monthly = /month|\/ ?m\b|per m\b/.test(l.n), yearly = /year|annual|\/ ?y\b/.test(l.n);
        if (rule.key === 'salary' && monthly) value *= 12;
        if ((rule.key === 'living' || rule.key === 'invest') && yearly && !monthly) value /= 12;
      }
      if (!Number.isFinite(value)) continue;
      out.set(rule.key, { key: rule.key, value, raw, sheet: s.name, ref: refName(rr, cc), label: l.text });
    }
  }
  const keyOrder = RULES.map(r => r.key);
  return [...out.values()].sort((a, b) => keyOrder.indexOf(a.key) - keyOrder.indexOf(b.key));
}
