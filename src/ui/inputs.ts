// The input form, rendered from the schema. Values out of bounds are refused with an inline message.
import type { Inputs } from '../engine';
import { esc, fmtMoney, formatInput, inputToEngine, parseNumber, unitSymbol } from './format';
import { FIELD_BY_KEY, GROUPS, crossChecks, fieldError, type Field, type NumField } from './schema';
import { S, pushHistory, save } from './state';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const unitOf = (f: NumField) => (f.kind === 'money' ? unitSymbol(S.cur) : f.kind === 'pct' ? '%' : '');

function fieldHtml(f: Field): string {
  const id = 'f_' + f.key, err = `<div class="ferr" id="e_${f.key}" role="alert" hidden></div>`;
  if (f.kind === 'bool') return `<div class="chk"><input type="checkbox" id="${id}"><label for="${id}">${esc(f.label)}</label></div>`;
  if (f.kind === 'sel') return `<div class="f"><label for="${id}">${esc(f.label)}</label><select id="${id}">${f.options.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></div>`;
  const unit = unitOf(f);
  return `<div class="f"><label for="${id}">${esc(f.label)}${unit ? ` <span class="u" data-k="${f.kind}">${unit}</span>` : ''}</label><input id="${id}" inputmode="decimal" data-t="${f.kind}" aria-describedby="e_${f.key}">${err}</div>`;
}

export function renderFields(): void {
  byId('fields').innerHTML = GROUPS.map(g => `<details ${g.open ? 'open' : ''}><summary>${esc(g.title)}</summary>${g.fields.map(fieldHtml).join('')}</details>`).join('');
  fillFields();
}

/** Writes the stored values into the form (after load, undo, reset or a currency switch). */
export function fillFields(): void {
  for (const g of GROUPS) for (const f of g.fields) {
    const el = byId<HTMLInputElement & HTMLSelectElement>('f_' + f.key);
    const v = S.inp[f.key];
    if (f.kind === 'bool') el.checked = !!v;
    else if (f.kind === 'sel') el.value = String(v);
    else { el.value = formatInput(v as number, f.kind, S.cur, S.inp.eurDkk); setError(f.key, null); }
  }
  document.querySelectorAll<HTMLElement>('.u[data-k=money]').forEach(u => { u.textContent = unitSymbol(S.cur); });
}

function setError(key: keyof Inputs, msg: string | null): void {
  const el = byId('f_' + key), box = byId('e_' + key);
  if (!box) return;
  box.hidden = !msg; box.textContent = msg ?? '';
  if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
}

function boundText(f: NumField, v: number): string {
  if (f.kind === 'money') return fmtMoney(v, S.cur, S.inp.eurDkk);
  if (f.kind === 'pct') return `${+(v * 100).toFixed(2)}%`.replace('.', ',');
  return String(v).replace('.', ',');
}

/**
 * Reads one changed control. Returns true when the inputs changed (caller re-runs the model).
 * Refused values stay in the box with a message; the model keeps the last valid value.
 */
export function readField(el: HTMLInputElement | HTMLSelectElement): boolean {
  const key = el.id.slice(2) as keyof Inputs, f = FIELD_BY_KEY.get(key);
  if (!f) return false;
  let v: unknown;
  if (f.kind === 'bool') v = (el as HTMLInputElement).checked;
  else if (f.kind === 'sel') v = el.value;
  else {
    const n = parseNumber(el.value, f.kind);
    if (!Number.isFinite(n)) { setError(key, 'Enter a number.'); return false; }
    v = inputToEngine(n, f.kind, S.cur, S.inp.eurDkk);
    const why = fieldError(f, v);
    if (why === 'int') { setError(key, 'Enter a whole number.'); return false; }
    if (why === 'min' || why === 'max') { setError(key, `Enter a value from ${boundText(f, f.min)} to ${boundText(f, f.max)}.`); return false; }
  }
  const next = { ...S.inp, [key]: v } as Inputs;
  const blocking = crossChecks(next).find(i => i.level === 'error' && i.keys.includes(key));
  if (blocking) { setError(key, blocking.msg); return false; }
  setError(key, null);
  pushHistory();
  S.inp = next; save();
  if (f.kind !== 'bool' && f.kind !== 'sel') el.value = formatInput(v as number, f.kind, S.cur, S.inp.eurDkk);
  return true;
}
