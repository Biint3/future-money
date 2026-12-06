// Children under Spending: one date of birth each (a future date is a planned child), with a short
// read-out of the years their costs and the child benefit run.
import { ageOn, birthday, dayOf, isIsoDate, isoOf } from '../engine';
import { dateInputHtml, setDateValue } from './datePicker';
import { esc, fmtDate, parseDate } from './format';
import { S, pushHistory, save } from './state';
import { byId, setError } from './inputs';
import { countriesLivedIn } from './schema';

const kid = (i: number) => `k${i}`;

/** "4 years old today, costs until 18 on 05.03.2040" or "planned: from 01.06.2028 to …". */
function readout(born: string): string {
  const b = dayOf(born), t = dayOf(S.inp.startDate), until = fmtDate(isoOf(birthday(b, 18)));
  if (b > t) return `Planned: from ${fmtDate(born)} until 18 (${until})`;
  const age = ageOn(b, t);
  return age >= 18 ? 'Already 18 or older: no costs or child benefit' : `${age} year${age === 1 ? '' : 's'} old today, until 18 (${until})`;
}

export function renderChildren(): void {
  const box = byId('kids');
  if (!box) return;
  const C = S.inp.children;
  const max = `${+S.inp.startDate.slice(0, 4) + 40}-12-31`;
  box.innerHTML = C.length
    ? C.map((d, i) => `<div class="f kid"><label for="${kid(i)}">Child ${i + 1}, born</label>${dateInputHtml(kid(i), '1950-01-01', max, `aria-describedby="e_${kid(i)} r_${kid(i)}"`)}<p class="note kidnote"><span id="r_${kid(i)}">${esc(readout(d))}</span><button type="button" class="btn small" data-kid-rm="${i}" aria-label="Remove child ${i + 1}">Remove</button></p><div class="ferr" id="e_${kid(i)}" role="alert" hidden></div></div>`).join('')
    : `<p class="note">No children. Add one (or a planned one, with a future date) to count their costs${countriesLivedIn(S.inp).has('dk') ? ' and, in Denmark, the børne- og ungeydelse (child benefit)' : ''}.</p>`;
  C.forEach((d, i) => setDateValue(byId(kid(i)) as HTMLInputElement, d));
}

/** A changed date of birth. Returns true when the inputs changed. */
export function childChanged(i: number, el: HTMLInputElement): boolean {
  const v = parseDate(el.value);
  if (!v || !isIsoDate(v)) { setError(el.id, 'Enter a date of birth as dd.mm.yyyy.'); return false; }
  setError(el.id, null);
  pushHistory(`the change to child ${i + 1}`);
  S.inp = { ...S.inp, children: S.inp.children.map((d, j) => (j === i ? v : d)) }; save();
  const r = byId(`r_${kid(i)}`);
  if (r) r.textContent = readout(v);
  return true;
}

export function childClick(t: HTMLElement): boolean {
  if (t.id === 'addKid') {
    if (S.inp.children.length >= 12) return false;
    pushHistory('adding a child');
    // a planned child: two years after the youngest, or a year from today
    const latest = [...S.inp.children].sort().at(-1);
    const from = latest && latest > S.inp.startDate ? latest : S.inp.startDate;
    const y = +from.slice(0, 4) + (latest && latest > S.inp.startDate ? 2 : 1);
    S.inp = { ...S.inp, children: [...S.inp.children, `${y}${from.slice(4)}`.replace('-02-29', '-02-28')] }; save();
    renderChildren();
    byId(kid(S.inp.children.length - 1))?.focus();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-kid-rm]');
  if (b) {
    const i = +b.dataset.kidRm!;
    pushHistory(`removing child ${i + 1}`);
    S.inp = { ...S.inp, children: S.inp.children.filter((_, j) => j !== i) }; save();
    renderChildren();
    return true;
  }
  return false;
}
