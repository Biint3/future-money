// The input form, rendered from the schema. Values out of bounds are refused with an inline message.
import type { CareerStep, Home, Inputs } from '../engine';
import { dateInputHtml, setDateValue } from './datePicker';
import { esc, fmtDate, fmtMoney, formatInput, inputToEngine, parseDate, parseNumber, unitSymbol } from './format';
import { FIELD_BY_KEY, GROUPS, countrySummary, crossChecks, fieldError, helpOf, labelOf, optionsOf, shown, type Field, type NumField } from './schema';
import { TAX_SYSTEM_NAMES, type TaxSystemId } from '../engine';
import { S, pushHistory, save } from './state';
import { renderHomes, homeChanged } from './homes';
import { PARTNER, careerChanged, renderCareer } from './career';
import { childChanged, renderChildren } from './children';
import { renderThings, thingChanged } from './things';
import type { Thing } from '../engine';

/** Spending fields shown under the children list. */
const KID_KEYS = new Set<string>(['childCost', 'childBenefit']);

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const unitOf = <T>(f: NumField<T>) => (f.kind === 'money' ? unitSymbol(S.cur) : f.kind === 'pct' ? '%' : '');

/** One labelled control. `id` is the control's id; its error box is "e_" + id. */
export function fieldHtml<T>(f: Field<T>, o: T, id: string): string {
  const h = helpOf(f, o), label = esc(labelOf(f, o)), help = f.help ? `<p class="fhelp" id="h_${id}"${h ? '' : ' hidden'}>${esc(h)}</p>` : '';
  const err = `<div class="ferr" id="e_${id}" role="alert" hidden></div>${help}`, desc = `e_${id}${f.help ? ` h_${id}` : ''}`;
  if (f.kind === 'bool') return `<div class="chk${f.help ? ' chkh' : ''}"><input type="checkbox" id="${id}"${f.help ? ` aria-describedby="h_${id}"` : ''}><label for="${id}">${label}</label>${help}</div>`;
  if (f.kind === 'sel') return `<div class="f"><label for="${id}">${label}</label><select id="${id}"${f.help ? ` aria-describedby="h_${id}"` : ''}>${optionsOf(f, o).map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select>${help}</div>`;
  if (f.kind === 'text') return `<div class="f"><label for="${id}">${label}</label><input id="${id}" maxlength="${f.maxLength}" aria-describedby="e_${id}">${err}</div>`;
  // dd.mm.yyyy with a calendar (datePicker.ts), not the browser's date input
  if (f.kind === 'date') return `<div class="f"><label for="${id}">${label}</label>${dateInputHtml(id, f.min, f.max, `aria-describedby="e_${id}"`)}${err}</div>`;
  if (f.slider) {
    const pc = (x: number) => +(x * 100).toFixed(6);
    return `<div class="f fsl"><label for="${id}">${label}</label><input type="range" id="${id}" min="${pc(f.min)}" max="${pc(f.max)}" step="${pc(f.slider.step)}" aria-describedby="o_${id}${f.help ? ` h_${id}` : ''}"><output id="o_${id}" for="${id}" class="fslo"></output>${err}</div>`;
  }
  const unit = unitOf(f);
  return `<div class="f"><label for="${id}">${label}${unit ? `<span class="sr"> (${unit === '%' ? 'percent' : unit})</span>` : ''}</label><span class="inu"><input id="${id}" inputmode="decimal" data-t="${f.kind}" aria-describedby="${desc}"${unit ? ` class="hasu"` : ''}>${unit ? `<span class="u" data-k="${f.kind}" aria-hidden="true">${unit}</span>` : ''}</span>${err}</div>`;
}

/** Writes a stored value into its control. */
export function fillControl<T>(f: Field<T>, v: unknown, id: string): void {
  const el = byId<HTMLInputElement & HTMLSelectElement>(id);
  if (!el) return;
  if (f.kind === 'bool') el.checked = !!v;
  else if (f.kind === 'sel' || f.kind === 'text') { el.value = String(v); setError(id, null); }
  else if (f.kind === 'date') { setDateValue(el as HTMLInputElement, String(v)); setError(id, null); }
  else if (f.slider) { el.value = String(Math.round((v as number) * 100)); sliderText(id, v as number); setError(id, null); }
  else { el.value = formatInput(v as number, f.kind, S.cur, S.inp.eurDkk); setError(id, null); }
}

/** A slider's readout of what its value means (also given to screen readers). */
export function sliderText(id: string, v: number): void {
  const f = FIELD_BY_KEY.get(id.replace(/^f_/, '')), out = byId('o_' + id), el = byId(id);
  if (!f || f.kind === 'bool' || f.kind === 'sel' || f.kind === 'text' || f.kind === 'date' || !f.slider || !out) return;
  const t = f.slider.text(v, S.inp);
  out.textContent = t; el?.setAttribute('aria-valuetext', t.replace(/\n/g, ', '));
}

export function setError(id: string, msg: string | null): void {
  const el = byId(id), box = byId('e_' + id);
  if (!el || !box) return;
  box.hidden = !msg; box.textContent = msg ?? '';
  if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
}

function boundText<T>(f: NumField<T>, v: number): string {
  if (f.kind === 'money') return fmtMoney(v, S.cur, S.inp.eurDkk);
  if (f.kind === 'pct') return `${+(v * 100).toFixed(2)}%`.replace('.', ',');
  return String(v).replace('.', ',');
}

/** Reads a control into an engine value, or returns a message for the user. */
export function readControl<T>(f: Field<T>, el: HTMLInputElement | HTMLSelectElement): { v: unknown } | { msg: string } {
  if (f.kind === 'bool') return { v: (el as HTMLInputElement).checked };
  if (f.kind === 'sel') return { v: el.value };
  if (f.kind === 'text') { const t = el.value.trim(); return fieldError(f, t) ? { msg: 'Enter a name.' } : { v: t }; }
  if (f.kind === 'date') {
    // the field holds dd.mm.yyyy (short forms are rewritten before this reads it)
    const d = parseDate(el.value);
    if (!d) return { msg: 'Enter a date as dd.mm.yyyy, or pick one in the calendar.' };
    return fieldError(f, d) ? { msg: `Enter a date from ${fmtDate(f.min)} to ${fmtDate(f.max)}.` } : { v: d };
  }
  const n = parseNumber(el.value, f.kind);
  if (!Number.isFinite(n)) return { msg: 'Enter a number.' };
  const v = inputToEngine(n, f.kind, S.cur, S.inp.eurDkk);
  const why = fieldError(f, v);
  if (why === 'int') return { msg: 'Enter a whole number.' };
  if (why === 'min' || why === 'max') return { msg: `Enter a value from ${boundText(f, f.min)} to ${boundText(f, f.max)}.` };
  return { v };
}

/** Accepts the new inputs unless a cross-field check refuses them, then reformats the control. */
export function commit<T>(next: Inputs, issueKey: string, f: Field<T>, el: HTMLInputElement | HTMLSelectElement, v: unknown): boolean {
  const blocking = crossChecks(next).find(i => i.level === 'error' && i.keys.includes(issueKey));
  if (blocking) { setError(el.id, blocking.msg); return false; }
  setError(el.id, null);
  const name = el.closest('label')?.firstChild?.textContent?.trim() || (typeof f.label === 'string' ? f.label : '');
  pushHistory(name ? `the change to ${name}` : undefined);
  S.inp = next; save();
  if (f.kind === 'date') setDateValue(el as HTMLInputElement, v as string);
  else if (f.kind !== 'bool' && f.kind !== 'sel' && f.kind !== 'text') {
    if (f.slider) sliderText(el.id, v as number); else el.value = formatInput(v as number, f.kind, S.cur, S.inp.eurDkk);
  }
  return true;
}

const countryName = (id: TaxSystemId) => (id === 'flat' ? 'Other country' : TAX_SYSTEM_NAMES[id].replace(/ \(.*\)$/, ''));
/** A group's fields; those of a country go in a folded card per country, shown while the plan uses it. */
function groupFields(fields: Field[]): string {
  const plain = fields.filter(f => !f.country).map(f => fieldHtml(f, S.inp, 'f_' + f.key)).join('');
  const ids = [...new Set(fields.flatMap(f => (f.country ? [f.country] : [])))];
  return plain + ids.map(id => `<details class="ccard" id="cc_${id}"><summary><b>${esc(countryName(id))}</b> <span class="csum" id="csum_${id}"></span></summary>${
    fields.filter(f => f.country === id).map(f => fieldHtml(f, S.inp, 'f_' + f.key)).join('')}</details>`).join('');
}

export function renderFields(): void {
  byId('fields').innerHTML = GROUPS.map((g, gi) => `<details ${g.open ? 'open' : ''}><summary>${esc(g.title)}</summary>${g.note ? `<p class="note" id="gnote${gi}"></p>` : ''}${g.children ? '<div class="hread" id="spendSum"></div>' : ''}${groupFields(g.children ? g.fields.filter(f => !KID_KEYS.has(f.key)) : g.fields)}${g.career ? '<h3 class="sub3">Breaks, job changes and moves abroad</h3><div id="career"></div><div class="btns"><button type="button" class="btn" id="addBreak">+ Add a break</button><button type="button" class="btn" id="addJob">+ Add a job change</button><button type="button" class="btn" id="addMove">+ Add a move abroad</button></div>' : ''}${g.partnerCareer ? '<div id="pcareerWrap"><h3 class="sub3">Partner\'s breaks and job changes</h3><div id="pcareer"></div><div class="btns"><button type="button" class="btn" id="addPBreak">+ Add a break</button><button type="button" class="btn" id="addPJob">+ Add a job change</button></div></div>' : ''}${g.children ? `<h3 class="sub3">Children</h3><div id="kids"></div>${groupFields(g.fields.filter(f => KID_KEYS.has(f.key)))}<button type="button" class="btn" id="addKid">+ Add a child</button>` : ''}${g.homes ? '<div id="homes"></div><button type="button" class="btn" id="addHome">+ Add a home</button>' : ''}${g.things ? '<h3 class="sub3">Things you own</h3><div id="things"></div><button type="button" class="btn" id="addThing">+ Add a thing you own</button>' : ''}</details>`).join('');
  fillFields();
}

/** Writes the stored values into the form (after load, undo, reset or a currency switch). */
export function fillFields(): void {
  GROUPS.forEach((g, gi) => { const n = byId(`gnote${gi}`); if (n && g.note) { n.textContent = g.note(S.inp); n.hidden = !n.textContent; } });
  for (const g of GROUPS) for (const f of g.fields) fillControl(f, S.inp[f.key], 'f_' + f.key);
  document.querySelectorAll<HTMLElement>('.u[data-k=money]').forEach(u => { u.textContent = unitSymbol(S.cur); });
  renderHomes();
  renderCareer();
  renderChildren();
  renderThings();
  refreshShown();
}

/** Hides the settings of countries the plan does not use (and shows them once it does). */
export function refreshShown(): void {
  // group notes that depend on the inputs (a partner: whose costs are whose)
  GROUPS.forEach((g, gi) => { const n = document.getElementById(`gnote${gi}`); if (n && g.note) { n.textContent = g.note(S.inp); n.hidden = !n.textContent; } });
  for (const g of GROUPS) for (const f of g.fields) {
    if (!f.show) continue;
    const box = byId('f_' + f.key)?.closest<HTMLElement>('.f, .chk');
    if (box) box.hidden = !shown(f, S.inp);
  }
  const pw = document.getElementById('pcareerWrap');
  if (pw) pw.hidden = !S.inp.partner;
  // a country's card shows while any of its settings applies, with a one-line summary
  document.querySelectorAll<HTMLDetailsElement>('details.ccard').forEach(d => {
    const id = d.id.slice(3) as TaxSystemId;
    d.hidden = !GROUPS.some(g => g.fields.some(f => f.country === id && shown(f, S.inp)));
    const s = document.getElementById('csum_' + id);
    if (s) s.textContent = countrySummary(id, S.inp);
  });
  // labels that name a country's terms (ASK, folkepension) follow the country you live in
  for (const g of GROUPS) for (const f of g.fields) {
    if (typeof f.label !== 'function') continue;
    const t = document.querySelector(`label[for="f_${f.key}"]`)?.firstChild;
    if (t && t.nodeType === Node.TEXT_NODE) t.textContent = labelOf(f, S.inp) + (t.nextSibling ? ' ' : '');
  }
  for (const g of GROUPS) for (const f of g.fields) {
    if (f.kind !== 'sel' || !f.options.some(([, n]) => typeof n === 'function')) continue;
    const el = document.getElementById('f_' + f.key) as HTMLSelectElement | null;
    if (el) optionsOf(f, S.inp).forEach(([, n], j) => { if (el.options[j]) el.options[j].text = n; });
  }
  for (const g of GROUPS) for (const f of g.fields) {
    if (typeof f.help !== 'function') continue;
    const p = document.getElementById('h_f_' + f.key);
    if (p) { const h = helpOf(f, S.inp); p.textContent = h; p.hidden = !h; }
  }
}

/**
 * Reads one changed control. Returns true when the inputs changed (caller re-runs the model).
 * Refused values stay in the box with a message; the model keeps the last valid value.
 */
export function readField(el: HTMLInputElement | HTMLSelectElement): boolean {
  const m = /^h(\d+)_(\w+)$/.exec(el.id);
  if (m) return homeChanged(+m[1], m[2] as keyof Home, el);
  const c = /^c(\d+)_(\w+)$/.exec(el.id);
  if (c) return careerChanged(+c[1], c[2] as keyof CareerStep, el);
  const pc = /^pc(\d+)_(\w+)$/.exec(el.id);
  if (pc) return careerChanged(+pc[1], pc[2] as keyof CareerStep, el, PARTNER);
  const t = /^t(\d+)_(\w+)$/.exec(el.id);
  if (t) return thingChanged(+t[1], t[2] as keyof Thing, el);
  const k = /^k(\d+)$/.exec(el.id);
  if (k) return childChanged(+k[1], el as HTMLInputElement);
  const key = el.id.slice(2), f = FIELD_BY_KEY.get(key);
  if (!f) return false;
  const r = readControl(f, el);
  if ('msg' in r) { setError(el.id, r.msg); return false; }
  return commit({ ...S.inp, [key]: r.v } as Inputs, key, f, el, r.v);
}
