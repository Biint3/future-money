// "Plan vs. reality": record check-ins, save plans, and compare them in a chart and a table.
import type { ECharts } from 'echarts';
import type { RunResult } from '../engine';
import { dayOf, yearsBetween } from '../engine';
import { axisFmt, esc, fmtDate, fmtMoney, formatInput, inputToEngine, parseDate, parseNumber, unitSymbol, type View } from './format';
import { S, activeName, editBaseline, inScenario, inputsFrom, loadIntoBaseline, pushHistory, save } from './state';
import { MAX_PLANS, addPlan, balancesToday, checkInFromInputs, checkInNetWorth, newId, planFromRun, planPointDay, planValueAt, trackVerdict, uniquePlanName, upsertCheckIn, type CheckIn, type Track } from './tracking';
import { FONT, moneyAxis, palette, type Option } from './charts/theme';
import { SCENARIOS_FULL, tryAsScenario } from './scenarioBar';
import { dateInputHtml } from './datePicker';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const msg = (t: string) => { byId('trackMsg').textContent = t; };
/** The tracking data before the last delete, for its Undo button. */
let undoTrack: Track | null = null;
const deleted = (what: string) => { byId('trackMsg').innerHTML = `Deleted ${esc(what)}. <button type="button" class="btn small" data-tr="undodel">Undo</button>`; };

const CK_FIELDS: [keyof CheckIn, string][] = [
  ['cash', 'Cash'], ['ask', 'ASK'], ['depot', 'Investment account'], ['pension', 'Pension'], ['home', 'Homes (value)'], ['debt', 'Loans'], ['things', 'Things you own'],
];

const NOW_FIELDS: ['cash' | 'ask' | 'depot' | 'pension', string][] = [['cash', 'Cash'], ['ask', 'Tax-advantaged account (ASK)'], ['depot', 'Investment account'], ['pension', 'Pension']];

/** "Update my balances": today's balances, prefilled from the form. Homes come from their cards. */
function renderNowForm(): void {
  const u = unitSymbol(S.cur), b = balancesToday(S.inp);
  const fields = NOW_FIELDS.filter(([k]) => k !== 'ask' || S.inp.ask > 0 || S.inp.taxSystem === 'dk' || S.inp.taxSystem === 'us');
  byId('ckNow').innerHTML = `<p class="note">Your balances today, ${fmtDate(S.inp.startDate)}. Saving records a check-in and updates the same fields in the form.</p>
    <div class="ckgrid">${fields.map(([k, n]) => `<label>${n} (${u})<input id="now_${k}" inputmode="decimal" value="${esc(formatInput(S.inp[k], 'money', S.cur, S.inp.eurDkk))}"></label>`).join('')}</div>
    ${b.home ? `<p class="note">Homes: ${esc(fmtMoney(b.home, S.cur, S.inp.eurDkk))} value, ${esc(fmtMoney(b.debt, S.cur, S.inp.eurDkk))} loans, from the home cards under Housing.</p>` : ''}
    ${b.things ? `<p class="note">Things you own: ${esc(fmtMoney(b.things, S.cur, S.inp.eurDkk))}, from their cards under Savings &amp; investing.</p>` : ''}
    <div class="btns"><button type="button" class="btn" id="ckNowSave">Save today's balances</button></div>`;
}

/** The "another date" form, in the display currency. */
export function renderCheckInForm(): void {
  const u = unitSymbol(S.cur);
  // prefilled from the latest check-in, or from today's balances: usually only a few figures change
  const base: Record<string, number> = { ...(S.track.checkins.at(-1) ?? balancesToday(S.inp)) };
  byId('ckForm').innerHTML = `<div class="ckgrid">
    <label>Date${dateInputHtml('ck_date', '1950-01-01', S.inp.startDate)}</label>
    ${CK_FIELDS.map(([k, n]) => `<label>${n} (${u})<input id="ck_${k}" inputmode="decimal" placeholder="0" value="${base[k] ? esc(formatInput(base[k], 'money', S.cur, S.inp.eurDkk)) : ''}"></label>`).join('')}
    <label style="grid-column:1/-1">Note<input id="ck_note" maxlength="200" style="text-align:left" placeholder="optional"></label>
  </div><div class="btns"><button type="button" class="btn" id="ckAdd">Add check-in</button></div>`;
}

/** Handles the card's buttons. Returns true when the tracking data changed (the page then re-runs). */
export function trackClick(t: HTMLElement, res: RunResult | null, afterInputsChange: () => void): boolean {
  if (t.id === 'ckToday') {
    const box = byId('ckNow'), open = box.hidden;
    box.hidden = !open; t.setAttribute('aria-expanded', String(open));
    if (open) renderNowForm();
    return false;
  }
  if (t.id === 'ckNowSave') {
    const next = { ...S.inp };
    for (const [k, n] of NOW_FIELDS) {
      const text = byId<HTMLInputElement>(`now_${k}`).value.trim();
      const x = text === '' ? 0 : parseNumber(text, 'money');
      if (!Number.isFinite(x) || x < 0) { msg(`Enter a number for ${n}.`); return false; }
      next[k] = inputToEngine(x, 'money', S.cur, S.inp.eurDkk);
    }
    // one step: the form's balances become today's (the baseline's: every scenario shares them), and today's check-in records them
    pushHistory('updating your balances', false, true);
    editBaseline(b => ({ ...b, ...Object.fromEntries(NOW_FIELDS.map(([k]) => [k, next[k]])) }));
    S.track = upsertCheckIn(S.track, checkInFromInputs(S.inp, newId()));
    save(); afterInputsChange();
    byId('ckNow').hidden = true; byId('ckToday').setAttribute('aria-expanded', 'false');
    msg(`Recorded your balances of today, ${fmtDate(S.inp.startDate)}, and put them in the form${inScenario() ? ', shared by every scenario' : ''} (Undo brings the old ones back).`);
    return true;
  }
  if (t.id === 'planSave') {
    if (!res) return false;
    const box = byId<HTMLInputElement>('planName'), name = uniquePlanName(S.track, (box.value.trim() || (inScenario() ? `${activeName()}, ${fmtDate(S.inp.startDate)}` : `Plan of ${fmtDate(S.inp.startDate)}`)).slice(0, 80));
    const next = addPlan(S.track, planFromRun(name.slice(0, 80), res, newId()));
    if (!next) { msg(`You can keep up to ${MAX_PLANS} saved plans. Delete one first.`); return false; }
    S.track = next; box.value = ''; save(); msg(`Saved "${name}". Record check-ins over the coming months to see how it turns out.`);
    return true;
  }
  if (t.id === 'ckAdd') {
    const date = parseDate(byId<HTMLInputElement>('ck_date').value);
    if (!date) { msg('Pick a date for the check-in.'); return false; }
    if (dayOf(date) > dayOf(S.inp.startDate)) { msg('A check-in records real balances, so its date cannot be in the future.'); return false; }
    const c: CheckIn = { id: newId(), date, cash: 0, ask: 0, depot: 0, pension: 0, home: 0, debt: 0, things: 0, note: byId<HTMLInputElement>('ck_note').value.trim().slice(0, 200) };
    for (const [k, n] of CK_FIELDS) {
      const text = byId<HTMLInputElement>(`ck_${k}`).value.trim();
      const v = text === '' ? 0 : parseNumber(text, 'money');
      if (!Number.isFinite(v) || v < 0) { msg(`Enter a number for ${n}.`); return false; }
      (c[k] as number) = inputToEngine(v, 'money', S.cur, S.inp.eurDkk);
    }
    S.track = upsertCheckIn(S.track, c); save(); renderCheckInForm();
    const det = byId('ckForm').closest('details'); if (det) det.open = false;
    msg(`Added the check-in of ${fmtDate(date)}.`);
    return true;
  }
  const act = t.closest<HTMLElement>('[data-tr]');
  if (!act) return false;
  const id = act.dataset.id!;
  if (act.dataset.tr === 'undodel') { if (!undoTrack) return false; S.track = undoTrack; undoTrack = null; save(); msg('Brought it back.'); return true; }
  if (act.dataset.tr === 'delck') {
    const c = S.track.checkins.find(x => x.id === id);
    undoTrack = S.track; S.track = { ...S.track, checkins: S.track.checkins.filter(x => x.id !== id) }; save();
    deleted(c ? `the check-in of ${fmtDate(c.date)}` : 'the check-in'); return true;
  }
  if (act.dataset.tr === 'delplan') {
    const p = S.track.plans.find(x => x.id === id);
    undoTrack = S.track; S.track = { ...S.track, plans: S.track.plans.filter(x => x.id !== id) }; save();
    deleted(p ? `"${p.name}"` : 'the plan'); return true;
  }
  if (act.dataset.tr === 'tryplan') {
    const p = S.track.plans.find(x => x.id === id);
    if (!p) return false;
    // the scenario bar re-runs the page and puts the focus on the new scenario: nothing more to do here
    const r = tryAsScenario(p.name, inputsFrom({ ...p.inputs, startDate: S.inp.startDate }));
    if (r === 'same') msg(`"${p.name}" makes the same choices as your baseline: nothing to try.`);
    if (r === 'full') msg(SCENARIOS_FULL);
    return false;
  }
  if (act.dataset.tr === 'loadplan') {
    const p = S.track.plans.find(x => x.id === id);
    if (!p) return false;
    const wasScenario = inScenario();
    pushHistory(`loading "${p.name}"`);
    loadIntoBaseline(inputsFrom({ ...p.inputs, startDate: S.inp.startDate })); save(); afterInputsChange();
    msg(`Loaded "${p.name}" into the baseline${wasScenario || S.scen.list.length ? '; your scenarios now build on it' : ''} (Undo brings yours back). Balances are as they were on ${fmtDate(p.savedOn)}.`);
    return true;
  }
  return false;
}

const signed = (v: View, x: number) => (v.money(Math.abs(x)).match(/[1-9]/) ? `${x >= 0 ? '+' : '−'}${v.money(Math.abs(x))}` : v.money(0));

/** Check-ins shown in full; earlier ones are folded by year. */
const RECENT = 5;

/** The plan the table compares with; null = the verdict's plan. */
let cmpId: string | null = null;
/** The "Compare with" select changed. Returns true when the card needs redrawing. */
export function trackChange(t: HTMLElement): boolean {
  if (t.id !== 'trCmp') return false;
  cmpId = (t as HTMLSelectElement).value; return true;
}

export function renderTrack(chart: ECharts, v: View): void {
  const { checkins: CK, plans: PL } = S.track, C = palette();
  const empty = !CK.length && !PL.length;
  byId('fig4').hidden = empty;
  byId('keys4').innerHTML = empty ? '' : PL.map((p, i) => `<span><i style="background:${i < 5 ? `var(--s${i + 1})` : 'var(--mute)'}"></i>${esc(p.name)}</span>`).join('')
    + (CK.length ? '<span><i style="background:var(--ink);border-radius:50%"></i>Your check-ins</span>' : '');

  // table: one row per check-in against one chosen plan, projected and difference in their own columns
  const tvPlan = trackVerdict(S.track)?.plan;
  const cmp = PL.find(p => p.id === cmpId) ?? PL.find(p => p.name === tvPlan) ?? PL.at(-1);
  const row = (c: (typeof CK)[number]) => {
    const nw = checkInNetWorth(c);
    const pv = cmp ? planValueAt(cmp, c.date) : null, d = pv === null ? 0 : nw - pv;
    const cells = !cmp ? '' : pv === null ? '<td>–</td><td>–</td>' : `<td>${v.money(pv)}</td><td class="${!/[1-9]/.test(v.money(Math.abs(d))) ? '' : d >= 0 ? 'pos' : 'neg'}">${signed(v, d)}</td>`;
    return `<tr><td>${fmtDate(c.date)}${c.note ? `<br><span class="note">${esc(c.note)}</span>` : ''}</td><td><b>${v.money(nw)}</b></td>${cells}<td><button type="button" class="btn small" data-tr="delck" data-id="${esc(c.id)}" aria-label="Delete the check-in of ${fmtDate(c.date)}">Delete</button></td></tr>`;
  };
  const head = `<thead><tr><th>Check-in</th><th>Net worth</th>${cmp ? `<th>${PL.length > 1 ? 'Projected' : `"${esc(cmp.name)}" projected`}</th><th>Difference</th>` : ''}<th><span class="vh">Delete</span></th></tr></thead>`;
  const table = (list: typeof CK) => `<div class="scroll"><table>${head}<tbody>${list.map(row).join('')}</tbody></table></div>`;
  // the latest few in full; earlier ones (a Kontoro import brings years of month-ends) folded by year
  const newest = [...CK].reverse(), recent = newest.slice(0, RECENT), older = newest.slice(RECENT);
  const years = [...new Set(older.map(c => c.date.slice(0, 4)))];
  const wasOpen = new Set([...byId('trackTable').querySelectorAll<HTMLDetailsElement>('details[data-ck][open]')].map(d => d.dataset.ck!));
  const yearGroup = (y: string) => {
    const list = older.filter(c => c.date.startsWith(y)), n = list.length;
    return `<details class="ckyear" data-ck="${y}"${wasOpen.has(y) ? ' open' : ''}><summary><b>${y}</b> <span class="note">${n} check-in${n === 1 ? '' : 's'}, ${v.money(checkInNetWorth(list[0]))} on ${fmtDate(list[0].date)}</span></summary>${table(list)}</details>`;
  };
  const earlier = older.length ? `<details class="ckmore" data-ck="all"${wasOpen.has('all') ? ' open' : ''}><summary>Earlier check-ins (${older.length})</summary>${years.map(yearGroup).join('')}</details>` : '';
  // the end value in the chosen basis: deflated by the plan's own inflation when in today's money
  const endValue = (p: (typeof PL)[number]) => {
    const x = p.nw.at(-1)!, yrs = yearsBetween(dayOf(p.start), planPointDay(p, p.nw.length - 1));
    return v.real ? x / Math.pow(1 + p.inputs.inflation, yrs) : x;
  };
  const plans = PL.map(p => `<li><b>${esc(p.name)}</b>, saved ${fmtDate(p.savedOn)}: ${v.money(p.nw[0])} then → ${v.money(endValue(p))} projected at ${p.inputs.endAge} (${v.basisLabel}).
    <button type="button" class="btn small" data-tr="tryplan" data-id="${esc(p.id)}" aria-label="Try ${esc(p.name)} as a scenario">Try as a scenario</button>
    <button type="button" class="btn small" data-tr="loadplan" data-id="${esc(p.id)}" aria-label="Make ${esc(p.name)} my baseline">Make it my baseline</button>
    <button type="button" class="btn small" data-tr="delplan" data-id="${esc(p.id)}" aria-label="Delete ${esc(p.name)}">Delete</button></li>`).join('');
  const tv = trackVerdict(S.track);
  const onPlan = tv !== null && !/[1-9]/.test(v.money(Math.abs(tv.diff)));
  const verdict = tv ? `<p class="trackverdict">On ${fmtDate(tv.date)} you had <b>${v.money(tv.nw)}</b>, ${onPlan ? 'right on' : `<b class="${tv.diff >= 0 ? 'pos' : 'neg'}">${v.money(Math.abs(tv.diff))} ${tv.diff >= 0 ? 'ahead of' : 'behind'}</b>`} "${esc(tv.plan)}" (${v.money(tv.projected)} projected for that day).</p>`
    : CK.length && PL.length ? '<p class="note">No saved plan covers your latest check-in yet: save a plan, then record check-ins after it.</p>' : '';
  byId('trackTable').innerHTML = verdict + (empty
    ? '<p class="note">Nothing recorded yet. Every month or two, update the balances in the form and press "Update my balances"; save the plan you follow so you can see later how reality compares.</p>'
    : `${CK.length ? `${PL.length > 1 ? `<label class="cmpsel">Compare with <select id="trCmp">${PL.map(p => `<option value="${esc(p.id)}"${p === cmp ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}${table(recent)}${earlier}` : ''}
       ${PL.length ? `<p class="note">Saved plans (${PL.length} of ${MAX_PLANS}). Try as a scenario keeps your plan and compares its choices with today's balances; Make it my baseline replaces your plan with it, balances as they were then (Undo brings yours back).</p><ul class="check">${plans}</ul>` : ''}`);
  if (empty) return;

  // chart: time axis from the earliest record to 3 years after today (or the last check-in)
  const first = Math.min(...CK.map(c => dayOf(c.date)), ...PL.map(p => dayOf(p.start)));
  const last = Math.max(dayOf(S.inp.startDate) + 3 * 365, ...CK.map(c => dayOf(c.date)));
  const ms = (day: number) => day * 86_400_000;
  const series: NonNullable<Option['series']> = PL.map((p, i) => {
    const data: [number, number][] = [];
    for (let k = 0; k < p.nw.length; k++) { const d = planPointDay(p, k); if (d > last) break; data.push([ms(d), p.nw[k] / v.rate]); }
    return {
      name: p.name, type: 'line' as const, symbol: 'none', lineStyle: { width: 2, color: i < 5 ? C.s[i] : C.mute, type: i === 0 ? 'solid' as const : 'dashed' as const }, itemStyle: { color: i < 5 ? C.s[i] : C.mute }, data,
      ...(i === 0 ? { markLine: { symbol: 'none', silent: true, lineStyle: { color: C.mute, type: 'dotted' as const }, label: { formatter: 'today', color: C.mute }, data: [{ xAxis: ms(dayOf(S.inp.startDate)) }] } } : {}),
    };
  });
  if (CK.length) series.push({
    name: 'Your check-ins', type: 'scatter' as const, symbolSize: 10, itemStyle: { color: C.ink, borderColor: C.bg, borderWidth: 2 },
    data: CK.map(c => [ms(dayOf(c.date)), checkInNetWorth(c) / v.rate]),
  });
  const opt: Option = {
    animationDuration: 300, textStyle: { fontFamily: FONT },
    grid: { left: 56, right: 16, top: 16, bottom: 36 },
    tooltip: {
      trigger: 'item', backgroundColor: C.panel, borderColor: C.rule, textStyle: { color: C.ink, fontFamily: 'Overpass' },
      formatter: (p: unknown) => {
        const q = p as { seriesName: string; value: [number, number]; marker: string };
        const date = new Date(q.value[0]).toISOString().slice(0, 10);
        const head = `${q.marker}${esc(q.seriesName)}<br>${fmtDate(date)}: <b>${v.money(q.value[1] * v.rate)}</b>`;
        if (q.seriesName !== 'Your check-ins') return head;
        // a check-in: every plan's projection for that day
        return head + PL.map(pl => { const pv = planValueAt(pl, date); return pv === null ? '' : `<br>${esc(pl.name)}: ${v.money(pv)} (${signed(v, q.value[1] * v.rate - pv)})`; }).join('');
      },
    },
    xAxis: { type: 'time', min: ms(first), max: ms(last), axisLine: { lineStyle: { color: C.rule } }, axisLabel: { color: C.mute, hideOverlap: true }, splitLine: { show: false } },
    yAxis: { ...moneyAxis(C, axisFmt), scale: true },
    series,
  };
  chart.setOption(opt, true);
}
