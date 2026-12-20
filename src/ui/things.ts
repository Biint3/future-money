// Things you own, under Savings & investing: a card each (a car, furniture, a watch, art) with its value today and how
// that value changes. They are today's, like the balances: always the baseline's, the same in every scenario.
import { dayOf, thingValue, ymd, type Thing } from '../engine';
import { esc, fmtMoney } from './format';
import { MAX_THINGS, THING_FIELDS, THING_FIELD_BY_KEY, crossChecks, newThing, shown } from './schema';
import { S, editBaseline, inScenario, pushHistory, save } from './state';
import { byId, fieldHtml, fillControl, readControl, setError } from './inputs';

const tid = (i: number, k: string) => `t${i}_${k}`;
const money = (dkk: number) => fmtMoney(dkk, S.cur, S.inp.eurDkk);

/** "Worth about 81.000 kr in 5 years and 44.000 kr in 10" (nominal: what it would sell for then). */
export function thingReadout(t: Thing, start: string): string {
  if (t.rule === 'fixed') return 'Keeps the value you give it: update it now and then (an appraisal, a price you would get).';
  const s = dayOf(start), y = ymd(s).y;
  const at = (n: number) => money(thingValue(t, s, n));
  return `Worth about ${at(5)} in ${y + 5} and ${at(10)} in ${y + 10} (at the prices of then).`;
}

function card(t: Thing, i: number): string {
  const nameF = THING_FIELD_BY_KEY.get('name')!;
  return `<section class="hcard" aria-label="${esc(t.name)}">
    <div class="hhead">${fieldHtml(nameF, t, tid(i, 'name'))}<button type="button" class="btn small" data-thing-rm="${i}" aria-label="Remove ${esc(t.name)}">Remove</button></div>
    ${THING_FIELDS.filter(f => f.key !== 'name' && shown(f, t)).map(f => fieldHtml(f, t, tid(i, f.key))).join('')}
    <p class="note" id="${tid(i, 'read')}">${esc(thingReadout(t, S.inp.startDate))}</p>
  </section>`;
}

export function renderThings(): void {
  const box = document.getElementById('things');
  if (!box) return;
  const T = S.inp.things;
  const shared = inScenario() ? '<p class="note">The same in every plan, like your balances: a change here changes the baseline.</p>' : '';
  box.innerHTML = shared + (T.length
    ? T.map(card).join('')
    : '<p class="note">A car, furniture, a watch, art: what you own and keep counts in your net worth, never as money to spend. Add one with its value today and how that value changes.</p>');
  T.forEach((t, i) => { for (const f of THING_FIELDS) if (shown(f, t)) fillControl(f, t[f.key], tid(i, f.key)); });
  const add = document.getElementById('addThing') as HTMLButtonElement | null;
  if (add) add.disabled = T.length >= MAX_THINGS;
}

/** The baseline's things replaced (they are today's: every plan shares them). */
function setThings(things: Thing[], what: string): void {
  pushHistory(what, false);
  editBaseline(b => ({ ...b, things }));
  save();
}

/** A thing's control changed. Returns true when the inputs changed. */
export function thingChanged(i: number, key: keyof Thing, el: HTMLInputElement | HTMLSelectElement): boolean {
  const f = THING_FIELD_BY_KEY.get(key), t = S.base.things[i];
  if (!f || !t) return false;
  const r = readControl(f, el);
  if ('msg' in r) { setError(el.id, r.msg); return false; }
  const things = S.base.things.map((x, j) => (j === i ? { ...x, [key]: r.v } : x));
  const blocking = crossChecks({ ...S.base, things }).find(x => x.level === 'error' && x.keys.includes(`things.${i}.${key}`));
  if (blocking) { setError(el.id, blocking.msg); return false; }
  setError(el.id, null);
  setThings(things, `the change to ${t.name}`);
  if (key === 'rule') renderThings();
  else {
    fillControl(f, r.v, el.id);
    const read = byId(tid(i, 'read'));
    if (read) read.textContent = thingReadout(S.inp.things[i], S.inp.startDate);
    if (key === 'name') el.closest('section')?.setAttribute('aria-label', String(r.v));
  }
  return true;
}

/** Add and remove buttons. Returns true when the inputs changed. */
export function thingClick(t: HTMLElement): boolean {
  if (t.id === 'addThing') {
    if (S.base.things.length >= MAX_THINGS) return false;
    setThings([...S.base.things, newThing(S.base)], 'adding a thing you own');
    renderThings();
    byId(tid(S.inp.things.length - 1, 'name'))?.focus();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-thing-rm]');
  if (b) {
    const i = +b.dataset.thingRm!;
    setThings(S.base.things.filter((_, j) => j !== i), `removing "${S.base.things[i]?.name ?? 'a thing'}"`);
    renderThings();
    return true;
  }
  return false;
}
