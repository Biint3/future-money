// Breaks and job changes under Income & pension: one small card each, with a read-out of what it
// does to the salary. Today's job is the group's own fields.
import { TAX_SYSTEM_NAMES, birthday, careerSegments, dayOf, getTaxSystem, isoOf, pathSalary, planEnd, residence, stepIgnored, yearsBetween, type CareerStep, type Inputs } from '../engine';
import { esc, fmtDate, fmtDecimal, fmtMoney } from './format';
import { CAREER_FIELD_BY_KEY, CAREER_FIELDS, careerKey, defaultStepName, newCareerStep, shown } from './schema';
import { S, newItemId, pushHistory, save } from './state';
import { countryShort } from './taxNames';
import { byId, commit, fieldHtml, fillControl, readControl, setError } from './inputs';

const cid = (i: number, k: string) => `c${i}_${k}`;

const TAG: Record<CareerStep['kind'], string> = { break: 'Break', job: 'Job change', move: 'Move' };

function card(c: CareerStep, i: number): string {
  const nameF = CAREER_FIELD_BY_KEY.get('name')!;
  let body = CAREER_FIELDS.filter(f => f.key !== 'name' && f.key !== 'kind' && shown(f, c)).map(f => fieldHtml(f, c, cid(i, f.key))).join('');
  // a move always names a country
  if (c.kind === 'move') body = body.replace(/<option value="">[^<]*<\/option>/, '');
  return `<section class="hcard ccard" data-kind="${c.kind}" id="${cid(i, 'card')}" aria-label="${esc(c.name)}">
    <div class="hhead"><span class="ctag">${TAG[c.kind]}</span>${fieldHtml(nameF, c, cid(i, 'name'))}<button type="button" class="btn small" data-cact="remove" data-i="${i}" aria-label="Remove ${esc(c.name)}">Remove</button></div>
    ${body}
    <div class="hread" id="${cid(i, 'read')}"></div>
  </section>`;
}

export function renderCareer(): void {
  const box = byId('career');
  if (!box) return;
  const C = S.inp.career;
  box.innerHTML = C.length
    ? '<p class="ctl" id="careerLine"></p>' + C.map(card).join('')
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
  renderCareerLine(I, end);
  I.career.forEach((c, i) => {
    const box = byId(cid(i, 'read'));
    if (!box) return;
    if (c.kind === 'move' || (c.kind === 'job' && c.country)) {
      const why = stepIgnored(I, c, end);
      if (why) { box.innerHTML = `<p>⚠ Not used: ${esc(why)}.</p>`; if (c.kind === 'move') return; }
    }
    // a move: one line, the rest folded (left open if you opened it: the card is redrawn on every change)
    if (c.kind === 'move') { const open = !!box.querySelector<HTMLDetailsElement>('details.mvmore')?.open; box.innerHTML = moveReadout(I, c, end, open); return; }
    const k = segs.findIndex(s => s.step === i && s.from === Math.max(start, dayOf(c.from)));
    if (k < 0) {
      box.innerHTML = `<p>⚠ Not used: ${c.kind === 'break' ? 'another break is already running on that date, so the two are merged' : 'it starts after the plan ends'}.</p>`;
      return;
    }
    const sg = segs[k];
    if (!sg.paid) {
      const back = segs.slice(k + 1).find(s => s.paid);
      const days = (back ? back.from : end) - sg.from, months = Math.round(days / 30.44);
      const lines = [`<b>${months} month${months === 1 ? '' : 's'} without salary</b>, ${fmtDate(c.from)} to ${back ? fmtDate(isoOf(back.from)) : 'the end'}. Living costs go on; monthly investing and pension contributions pause; cash, then investments, cover the gap.`];
      if (back && back.from < dayOf(c.to) && back.step !== i && I.career[back.step]) lines.unshift(`⚠ Cut short: "${esc(I.career[back.step].name)}" starts on ${fmtDate(isoOf(back.from))}, before the date you are back.`);
      if (back) {
        const s = yearly(segs.indexOf(back), back.from);
        lines.push(`Back on about ${money(s)} a year (${money(today(s, back.from))} in today's money).`);
        // both choices with their figures, so the difference shows before choosing
        const alt = careerSegments({ ...I, career: I.career.map((x, j) => (j === i ? { ...x, after: x.after === 'last' ? 'continue' : 'last' } : x)) }, end);
        const altBack = alt.find(s => s.paid && s.from === back.from);
        if (altBack && back.step === i) {
          const a = pathSalary(altBack, back.from, start), cont = c.after === 'last' ? a : s, last = c.after === 'last' ? s : a;
          setOptions(cid(i, 'after'), [`With missed raises: ≈ ${money(cont)} a year`, `As before the break: ≈ ${money(last)} a year`]);
        }
      }
      box.innerHTML = lines.map(l => `<p>${l}</p>`).join('');
    } else {
      const s = yearly(k, sg.from), stay = k > 0 ? pathSalary(segs[k - 1], sg.from, start) : s;
      setOptions(cid(i, 'salaryFrom'), [`What you would earn anyway: ≈ ${money(stay)}`, 'A new amount']);
      const diff = c.salaryFrom === 'set' && Math.abs(s - stay) > 1 ? ` That is ${s > stay ? '+' : '−'}${money(Math.abs(s - stay))} a year against staying.` : '';
      box.innerHTML = `<p><b>Starts on about ${money(s)} a year</b> (${money(today(s, sg.from))} in today's money), then +${fmtDecimal(c.growth * 100, 1)}% a year.${diff} Pension ${fmtDecimal((c.pensionOwn + c.pensionEmployer) * 100, 1)}% of salary.</p>`;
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
  if (key === 'salaryFrom' && r.v === 'set') {
    const I = S.inp, end = planEnd(I), start = dayOf(I.startDate), day = Math.max(start, dayOf(c.from));
    const segs = careerSegments(I, end), k = segs.findIndex(sg => sg.from <= day && day < sg.to);
    if (k >= 0) {
      const now = pathSalary(segs[k], day, start) / Math.pow(1 + I.inflation, yearsBetween(start, day));
      next = { ...next, salary: Math.round(now / 1000) * 1000 };
    }
  }
  const career = S.inp.career.map((x, j) => (j === i ? next : x));
  if (!commit({ ...S.inp, career } as Inputs, careerKey(i, key), f, el, r.v)) return false;
  if (RESHAPE.has(key) || next.name !== c.name) renderCareer(); else renderCareerReadouts();
  return true;
}

export function careerClick(t: HTMLElement): boolean {
  const go = t.closest<HTMLElement>('[data-cgo]');
  if (go) {
    const card = byId(cid(+go.dataset.cgo!, 'card'));
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    byId(cid(+go.dataset.cgo!, 'name'))?.focus({ preventScroll: true });
    return false;
  }
  if (t.id === 'addBreak' || t.id === 'addJob' || t.id === 'addMove') {
    pushHistory(t.id === 'addBreak' ? 'adding a break' : t.id === 'addJob' ? 'adding a job change' : 'adding a move');
    S.inp = { ...S.inp, career: [...S.inp.career, { ...newCareerStep(S.inp, t.id === 'addBreak' ? 'break' : t.id === 'addJob' ? 'job' : 'move'), id: newItemId('c') }] }; save();
    renderCareer();
    byId(cid(S.inp.career.length - 1, 'from'))?.focus();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-cact=remove]');
  if (b) {
    const i = +b.dataset.i!;
    pushHistory(`removing ${S.inp.career[i]?.name ? `"${S.inp.career[i].name}"` : 'a step'}`);
    S.inp = { ...S.inp, career: S.inp.career.filter((_, j) => j !== i) }; save();
    renderCareer();
    return true;
  }
  return false;
}

/** What a move changes: whose rules apply from then on, and what happens to the tax-advantaged account. One line,
 * with the rest folded under it. */
function moveReadout(I: Inputs, c: CareerStep, end: number, open = false): string {
  const R = residence(I, end), day = dayOf(c.from);
  const k = R.findIndex(r => r.from === day);
  if (k < 0) return `<p>You already live in ${esc(TAX_SYSTEM_NAMES[c.country || I.taxSystem])} then, so nothing changes.</p>`;
  const from = getTaxSystem(I, R[k - 1].id), to = getTaxSystem(I, R[k].id);
  const short = `<b>From ${fmtDate(c.from)}: ${esc(countryShort(to.id))}'s tax rules.</b>${from.wrapper ? ` Your ${esc(from.wrapper)} moves to the investment account.` : ''}`;
  const lines = [`You live in ${esc(TAX_SYSTEM_NAMES[to.id])} from then on: its rules tax your salary, pension payouts and investments. Income earned before the move is taxed where you lived then.`];
  if (from.wrapper) lines.push(`Your ${esc(from.wrapper)} is closed when you leave and its value moves to the investment account${to.wrapper ? `; new savings can go into ${esc(to.wrapper)}` : ''}.`);
  else if (to.wrapper) lines.push(`New savings can go into ${esc(to.wrapper)}.`);
  lines.push('Homes keep the rules of the country they are in; amounts stay in your display currency.');
  return `<details class="mvmore"${open ? ' open' : ''}><summary><span>${short}</span></summary>${lines.map(l => `<p>${l}</p>`).join('')}</details>`;
}

/** Rewrites a select's option texts (same order), keeping its value. */
function setOptions(id: string, texts: string[]): void {
  const el = document.getElementById(id) as HTMLSelectElement | null;
  if (el) texts.forEach((t, j) => { if (el.options[j]) el.options[j].text = t; });
}

/** "Today's job → Sabbatical 01.2029–12.2029 → New job 03.2030 → Move to Spain 01.2032 → Retire 2062". */
function renderCareerLine(I: Inputs, end: number): void {
  const el = byId('careerLine');
  if (!el) return;
  const my = (iso: string) => `${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
  const items = I.career.map((c, i) => ({ c, i })).sort((a, b) => a.c.from.localeCompare(b.c.from)).map(({ c, i }) => {
    const off = stepIgnored(I, c, end) ? ' class="off"' : '';
    const what = c.kind === 'break' ? `${esc(c.name)} ${my(c.from)}–${my(isoOf(dayOf(c.to) - 1))}` : c.kind === 'move' ? `Move to ${esc(shortName(c.country || I.taxSystem))} ${my(c.from)}` : `${esc(c.name)} ${my(c.from)}`;
    return `<button type="button" data-cgo="${i}"${off}>${what}</button>`;
  });
  const retire = isoOf(birthday(dayOf(I.birthDate), I.retireAge));
  el.innerHTML = ["<span>Today's job</span>", ...items, `<span>Retire ${retire.slice(0, 4)}</span>`].join(' → ');
}

const shortName = (id: CareerStep['country'] | Inputs['taxSystem']) => (id === 'flat' ? 'Other country' : TAX_SYSTEM_NAMES[id as Inputs['taxSystem']].replace(/ \(.*\)$/, ''));
