// What a scenario changes, in words, and how its key figures differ from the baseline's. Pure.
import { DEFAULTS, type Inputs, type Milestones, type RunResult } from '../engine';
import { fmtDate, type Currency } from './format';
import { CAREER_FIELD_BY_KEY, FIELD_BY_KEY, HOME_FIELD_BY_KEY, labelOf, type Field } from './schema';
import { applyScenario, changedKeys, childChanges, itemChanges, removedItems, type ListKey, type ScalarKey, type Scenario } from './scenarios';

/** A stored value as the form shows it: "6.000.000 kr", "806.000 €", "3,5%", "01.01.2028", "Yes". */
export function valueText<T>(f: Field<T>, v: unknown, cur: Currency, eurDkk: number): string {
  switch (f.kind) {
    case 'bool': return v ? 'Yes' : 'No';
    case 'sel': { const n = f.options.find(([k]) => k === v)?.[1]; return n === undefined ? String(v) : typeof n === 'function' ? n(DEFAULTS as T) : n; }
    case 'text': return String(v);
    case 'date': return fmtDate(String(v));
    case 'money': {
      const n = Math.round((v as number) / (cur === 'EUR' ? eurDkk : 1));
      return `${(n === 0 ? 0 : n).toLocaleString('da-DK').replace(/^-/, '−')} ${cur === 'EUR' ? '€' : 'kr'}`;
    }
    case 'pct': return `${+((v as number) * 100).toFixed(2)}%`.replace('.', ',');
    default: return String(v).replace('.', ',');
  }
}

/** How to put one change back: a plain input, a field of a home or work change (or the whole item), a child. */
export type Revert = { kind: 'input'; key: ScalarKey } | { kind: 'item'; list: ListKey; id: string; field?: string } | { kind: 'child'; date: string };

/** One line of "what this scenario changes": "Retirement age: 65 → 60". */
export interface ChangeLine { text: string; revert: Revert }

const itemName = (list: ListKey, x: { name?: string; kind?: string }) => (list === 'partnerCareer' ? `Partner: ${x.name || 'work change'}` : x.name || (list === 'homes' ? 'Home' : 'Work change'));

/** Every change a scenario makes, in form order: plain inputs, then homes, work changes and children. */
export function changeLines(base: Inputs, s: Scenario, cur: Currency): ChangeLine[] {
  const I = applyScenario(base, s), r = base.eurDkk, out: ChangeLine[] = [];
  for (const k of changedKeys(base, s)) {
    const f = FIELD_BY_KEY.get(k);
    if (!f) continue;
    out.push({ text: `${labelOf(f, I)}: ${valueText(f, base[k], cur, r)} → ${valueText(f, I[k], cur, r)}`, revert: { kind: 'input', key: k } });
  }
  for (const list of ['homes', 'career', 'partnerCareer'] as const) {
    const fields = (list === 'homes' ? HOME_FIELD_BY_KEY : CAREER_FIELD_BY_KEY) as Map<string, Field<unknown>>;
    for (const x of (I[list] ?? []) as { id?: string; name?: string }[]) {
      const c = itemChanges(base, s, list, x.id);
      if (c.added) { out.push({ text: `${itemName(list, x)}: added`, revert: { kind: 'item', list, id: x.id! } }); continue; }
      const b = ((base[list] ?? []) as { id?: string }[]).find(y => y.id === x.id) as Record<string, unknown>;
      for (const k of c.fields) {
        const f = fields.get(k);
        if (!f) continue;
        out.push({ text: `${itemName(list, x)}, ${labelOf(f, x).toLowerCase()}: ${valueText(f, b[k], cur, r)} → ${valueText(f, (x as Record<string, unknown>)[k], cur, r)}`, revert: { kind: 'item', list, id: x.id!, field: k } });
      }
    }
    for (const x of removedItems(base, s, list) as { id?: string; name?: string }[]) out.push({ text: `${itemName(list, x)}: removed`, revert: { kind: 'item', list, id: x.id! } });
  }
  const kids = childChanges(base, s);
  for (const d of kids.add) out.push({ text: `Child born ${fmtDate(d)}: added`, revert: { kind: 'child', date: d } });
  for (const d of kids.remove) out.push({ text: `Child born ${fmtDate(d)}: removed`, revert: { kind: 'child', date: d } });
  return out;
}

/** How a key figure compares with the baseline's: `better` null when it is the same or neither. */
export interface Delta { text: string; better: boolean | null }

/** Net worth at an age in a run, in today's money or nominal (the year the age is reached). */
export function netWorthAt(res: RunResult, age: number, real: boolean): number {
  const Y = res.years, r = Y.find(y => y.age === age) ?? Y[Y.length - 1];
  return real ? r.netWorth / r.deflator : r.netWorth;
}

const years = (n: number) => `${n} year${n === 1 ? '' : 's'}`;

/** An age milestone (sooner is better; null: not reached in the plan). */
function ageDelta(a: number | null, b: number | null, never = 'not reached'): Delta | null {
  if (a === b) return null;
  if (a !== null && b !== null) return a < b
    ? { text: `▲ ${years(b - a)} earlier than baseline`, better: true }
    : { text: `▼ ${years(a - b)} later than baseline`, better: false };
  return a !== null ? { text: `▲ Reached at ${a}; the baseline: ${never}`, better: true } : { text: `▼ Not reached; the baseline at ${b}`, better: false };
}

/**
 * The KPI row's comparison with the baseline, one per KPI in order (net worth at retirement, chance
 * the money lasts, financial independence, 1 M€, debt-free); null where nothing is shown: an age that
 * is the same, or the chance while either plan's markets are not simulated yet (`chance` null). Net
 * worth is compared at this plan's retirement age, so a scenario that retires earlier is compared at that age.
 */
export function kpiDeltas(
  cur: { res: RunResult; ms: Milestones }, base: { res: RunResult; ms: Milestones }, real: boolean, money: (dkk: number) => string,
  chance: { cur: number; base: number } | null = null,
): (Delta | null)[] {
  const age = cur.res.inputs.retireAge;
  const d = cur.ms.atRetire - netWorthAt(base.res, age, real), shown = money(Math.abs(d));
  const nw: Delta = /^0\b/.test(shown) ? { text: 'Same as baseline', better: null }
    : d > 0 ? { text: `▲ ${shown} more than the baseline at ${age}`, better: true } : { text: `▼ ${shown} less than the baseline at ${age}`, better: false };
  const hadDebt = (r: RunResult) => r.years.some(y => y.debt > 1);
  const debt = cur.ms.debtFree !== null && base.ms.debtFree !== null && hadDebt(cur.res) && hadDebt(base.res) ? ageDelta(cur.ms.debtFree, base.ms.debtFree) : null;
  // the chance in whole percentage points, as the KPI shows it
  const pts = chance ? Math.round(chance.cur * 100) - Math.round(chance.base * 100) : 0;
  const ch: Delta | null = !chance ? null : pts === 0 ? { text: 'Same as baseline', better: null }
    : { text: `${pts > 0 ? '▲' : '▼'} ${Math.abs(pts)} point${Math.abs(pts) === 1 ? '' : 's'} ${pts > 0 ? 'higher' : 'lower'} than the baseline`, better: pts > 0 };
  return [nw, ch, ageDelta(cur.ms.fiAge, base.ms.fiAge), ageDelta(cur.ms.millionEur, base.ms.millionEur), debt];
}

