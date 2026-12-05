// Breaks and job changes under Income & pension: one small card each, with a read-out of what it
// does to the salary. Today's job is the group's own fields.
import { TAX_SYSTEM_NAMES, careerSegments, dayOf, getTaxSystem, isoOf, pathSalary, planEnd, residence, stepIgnored, yearsBetween, type CareerStep, type Inputs } from '../engine';
import { esc, fmtDate, fmtMoney } from './format';
import { CAREER_FIELD_BY_KEY, CAREER_FIELDS, careerKey, defaultStepName, newCareerStep, shown } from './schema';
import { S, pushHistory, save } from './state';
import { byId, commit, fieldHtml, fillControl, readControl, setError } from './inputs';

const cid = (i: number, k: string) => `c${i}_${k}`;

function card(c: CareerStep, i: number): string {
  const nameF = CAREER_FIELD_BY_KEY.get('name')!;
  const body = CAREER_FIELDS.filter(f => f.key !== 'name' && shown(f, c)).map(f => fieldHtml(f, c, cid(i, f.key))).join('');
  return `<section class="hcard ccard" data-kind="${c.kind}" aria-label="${esc(c.name)}">
    <div class="hhead">${fieldHtml(nameF, c, cid(i, 'name'))}<button type="button" class="btn small" data-cact="remove" data-i="${i}" aria-label="Remove ${esc(c.name)}">Remove</button></div>
    ${body}
    <div class="hread" id="${cid(i, 'read')}"></div>
  </section>`;
}

export function renderCareer(): void {
  const box = byId('career');
  if (!box) return;
  const C = S.inp.career;
  box.innerHTML = C.length
    ? C.map(card).join('')
    : '<p class="note">You keep today\'s job until you retire. Add a break (sabbatical, parental leave, studies) or a job change with its own salary, raises and pension.</p>';
  C.forEach((c, i) => { for (const f of CAREER_FIELDS) if (shown(f, c)) fillControl(f, c[f.key], cid(i, f.key)); });
  renderCareerReadouts();
}

/** What each step does, from the salary path (deterministic, so no run is needed). */
export function renderCareerReadouts(): void {
  const I = S.inp, end = planEnd(I), start = dayOf(I.startDate);
  const segs = careerSegments(I, end);
  const money = (x: number) => fmtMoney(x, S.cur, I.eurDkk);
  const today = (x: number, day: number) => x / Math.pow(1 + I.inflation, yearsBetween(start, Math.max(start, day)));
  const yearly = (k: number, day: number) => pathSalary(segs[k], day, start);
  I.career.forEach((c, i) => {
    const box = byId(cid(i, 'read'));
    if (!box) return;
    if (c.kind === 'move' || (c.kind === 'job' && c.country)) {
      const why = stepIgnored(I, c, end);
      if (why) { box.innerHTML = `<p>⚠ Not used: ${esc(why)}.</p>`; if (c.kind === 'move') return; }
    }
    if (c.kind === 'move') { box.innerHTML = moveReadout(I, c, end); return; }
    const k = segs.findIndex(s => s.step === i && s.from === Math.max(start, dayOf(c.from)));
    if (k < 0) { box.innerHTML = '<p>⚠ Not used: see the note above the charts.</p>'; return; }
    const sg = segs[k];
    if (!sg.paid) {
      const back = segs.slice(k + 1).find(s => s.paid);
      const days = (back ? back.from : end) - sg.from, months = Math.round(days / 30.44);
      const lines = [`<b>${months} month${months === 1 ? '' : 's'} without salary</b>, ${fmtDate(c.from)} to ${back ? fmtDate(isoOf(back.from)) : 'the end'}. Living costs go on; monthly investing and pension contributions pause; cash, then investments, cover the gap.`];
      if (back) { const s = yearly(segs.indexOf(back), back.from); lines.push(`Back on about ${money(s)} a year (${money(today(s, back.from))} in today's money).`); }
      box.innerHTML = lines.map(l => `<p>${l}</p>`).join('');
    } else {
      const s = yearly(k, sg.from);
      box.innerHTML = `<p><b>Starts on about ${money(s)} a year</b> (${money(today(s, sg.from))} in today's money), then +${(c.growth * 100).toFixed(1).replace('.', ',')}% a year. Pension ${((c.pensionOwn + c.pensionEmployer) * 100).toFixed(1).replace('.', ',')}% of salary.</p>`;
    }
  });
}

/** These change which fields a card shows, so the cards are redrawn. */
const RESHAPE: ReadonlySet<keyof CareerStep> = new Set(['kind', 'salaryFrom', 'country']);

export function careerChanged(i: number, key: keyof CareerStep, el: HTMLInputElement | HTMLSelectElement): boolean {
  const f = CAREER_FIELD_BY_KEY.get(key), c = S.inp.career[i];
  if (!f || !c) return false;
  const r = readControl(f, el);
  if ('msg' in r) { setError(el.id, r.msg); return false; }
  let next: CareerStep = { ...c, [key]: r.v };
  // switching a break to a job (or back) gives it a fitting name if it still has the default one
  if (key === 'kind' && /^(Sabbatical|Break \d+|New job|Job \d+|Move abroad)$/.test(c.name)) next = { ...next, name: defaultStepName(r.v as CareerStep['kind']) };
  if (key === 'kind' && r.v === 'move' && !next.country) next = { ...next, country: (Object.keys(TAX_SYSTEM_NAMES).find(id => id !== S.inp.taxSystem) ?? 'dk') as CareerStep['country'] };
  const career = S.inp.career.map((x, j) => (j === i ? next : x));
  if (!commit({ ...S.inp, career } as Inputs, careerKey(i, key), f, el, r.v)) return false;
  if (RESHAPE.has(key) || next.name !== c.name) renderCareer(); else renderCareerReadouts();
  return true;
}

export function careerClick(t: HTMLElement): boolean {
  if (t.id === 'addBreak' || t.id === 'addJob' || t.id === 'addMove') {
    pushHistory();
    S.inp = { ...S.inp, career: [...S.inp.career, newCareerStep(S.inp, t.id === 'addBreak' ? 'break' : t.id === 'addJob' ? 'job' : 'move')] }; save();
    renderCareer();
    byId(cid(S.inp.career.length - 1, 'from'))?.focus();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-cact=remove]');
  if (b) {
    const i = +b.dataset.i!;
    pushHistory();
    S.inp = { ...S.inp, career: S.inp.career.filter((_, j) => j !== i) }; save();
    renderCareer();
    return true;
  }
  return false;
}

/** What a move changes: whose rules apply from then on, and what happens to the tax-advantaged account. */
function moveReadout(I: Inputs, c: CareerStep, end: number): string {
  const R = residence(I, end), day = dayOf(c.from);
  const k = R.findIndex(r => r.from === day);
  if (k < 0) return `<p>You already live in ${esc(TAX_SYSTEM_NAMES[c.country || I.taxSystem])} then, so nothing changes.</p>`;
  const from = getTaxSystem(I, R[k - 1].id), to = getTaxSystem(I, R[k].id);
  const lines = [`<b>From ${fmtDate(c.from)} you live in ${esc(TAX_SYSTEM_NAMES[to.id])}</b>: its rules tax your salary, pension payouts and investments from then on. Income earned before the move is taxed where you lived then.`];
  if (from.wrapper) lines.push(`Your ${esc(from.wrapper)} is closed when you leave and its value moves to the free investment account${to.wrapper ? `; new savings can go into ${esc(to.wrapper)}` : ''}.`);
  else if (to.wrapper) lines.push(`New savings can go into ${esc(to.wrapper)}.`);
  lines.push('Homes keep the rules of the country they are in; amounts stay in your display currency.');
  return lines.map(l => `<p>${l}</p>`).join('');
}
