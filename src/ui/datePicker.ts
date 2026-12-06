// Date fields: a text box in dd.mm.yyyy with a calendar button, in place of the browser's date input (hard to move
// by years, and shown in the browser's locale). Type a date in short forms (31.12.2030, 1.3.30, 3.2030, 2030), step
// the day, month or year under the caret with the arrow keys, or pick it in the calendar: month and year menus, a
// year back or forward, and the days of the month. The control's value stays text; parseDate reads dd.mm.yyyy.
import { esc } from './format';
import { MONTHS, daysIn, dmy, monthGrid, parseLooseDate, partAt, stepDate } from './dateText';

const CAL = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="11.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1.5 6.5h13M5 1.5v3M11 1.5v3" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';

/** The field: a text box (the id given) and its calendar button. `attrs`: more attributes for the box. */
export function dateInputHtml(id: string, min: string, max: string, attrs = ''): string {
  return `<span class="dp"><input type="text" id="${id}" class="dpin" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="dd.mm.yyyy" data-min="${min}" data-max="${max}" required ${attrs}><button type="button" class="dpbtn" data-dp="${id}" aria-label="Choose a date in a calendar" aria-haspopup="dialog" aria-expanded="false">${CAL}</button></span>`;
}

/** Shows an ISO date (or nothing) in a date field. */
export function setDateValue(el: HTMLInputElement, isoDate: string): void {
  el.value = isoDate ? dmy(isoDate) : '';
  el.dataset.iso = isoDate;
}

const thisYear = () => new Date().getFullYear();
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const bounds = (el: HTMLInputElement) => ({ min: el.dataset.min || '1900-01-01', max: el.dataset.max || '2199-12-31' });
/** What the box holds as ISO: what is typed if it reads as a date, else the last date set. */
const current = (el: HTMLInputElement) => parseLooseDate(el.value, el.dataset.iso || null, thisYear()) ?? (el.dataset.iso || null);
const editable = (el: HTMLInputElement) => !el.readOnly && !el.disabled;

/** Tells the page the date changed, as typing and leaving the box would. */
function commit(el: HTMLInputElement): void {
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---- typing and arrow keys ----

const pending = new Map<HTMLInputElement, number>();
function commitSoon(el: HTMLInputElement): void {
  clearTimeout(pending.get(el));
  pending.set(el, window.setTimeout(() => { pending.delete(el); if (el.isConnected) commit(el); }, 600));
}
function flush(el: HTMLInputElement): void {
  const t = pending.get(el);
  if (t === undefined) return;
  clearTimeout(t); pending.delete(el); commit(el);
}

function onKey(e: KeyboardEvent): void {
  const el = e.target as HTMLInputElement;
  if (!el.classList?.contains('dpin')) return;
  if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); if (editable(el)) open(el); return; }
  if (e.key === 'Enter') { flush(el); if (el.value !== dmy(el.dataset.iso || '0000-00-00')) commit(el); return; }
  if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !editable(el)) return;
  e.preventDefault();
  const { min, max } = bounds(el), base = current(el) ?? todayIso();
  const part = partAt(el.selectionStart ?? 0);
  const next = stepDate(base, part, e.key === 'ArrowUp' ? 1 : -1, min, max);
  setDateValue(el, next);
  // keep the part being stepped selected, so the next press steps it again
  const [a, b] = part === 'd' ? [0, 2] : part === 'm' ? [3, 5] : [6, 10];
  el.setSelectionRange(a, b);
  commitSoon(el);
}

/** Before the page reads a typed date: a short form becomes dd.mm.yyyy. */
function onChange(e: Event): void {
  const el = e.target as HTMLInputElement;
  if (!el.classList?.contains('dpin')) return;
  const d = parseLooseDate(el.value, el.dataset.iso || null, thisYear());
  if (d) setDateValue(el, d);
}

// ---- the calendar ----

let pop: HTMLDivElement | null = null;
let anchor: HTMLInputElement | null = null;
let view = { y: 2026, m: 1 };
let focusDay = '';

function render(): void {
  if (!pop || !anchor) return;
  const { min, max } = bounds(anchor), sel = current(anchor), today = todayIso();
  const y0 = +min.slice(0, 4), y1 = +max.slice(0, 4);
  const years: string[] = [];
  for (let y = y1; y >= y0; y--) years.push(`<option value="${y}"${y === view.y ? ' selected' : ''}>${y}</option>`);
  const monthStart = `${view.y}-${String(view.m).padStart(2, '0')}-01`;
  const rows = monthGrid(view.y, view.m).map(w => `<tr>${w.map(d => {
    if (!d) return '<td></td>';
    const off = d < min || d > max, n = +d.slice(8, 10);
    const label = new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    return `<td><button type="button" class="dpday${d === sel ? ' on' : ''}${d === today ? ' today' : ''}" data-day="${d}" tabindex="${d === focusDay ? 0 : -1}" aria-label="${esc(label)}"${d === sel ? ' aria-pressed="true"' : ''}${off ? ' disabled' : ''}>${n}</button></td>`;
  }).join('')}</tr>`).join('');
  pop.innerHTML = `<div class="dphead">
      <button type="button" class="dpnav" data-mv="-1" aria-label="Previous month"${monthStart <= min ? ' disabled' : ''}>‹</button>
      <select data-pick="m" aria-label="Month">${MONTHS.map((n, i) => `<option value="${i + 1}"${i + 1 === view.m ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <select data-pick="y" aria-label="Year">${years.join('')}</select>
      <button type="button" class="dpnav" data-mv="1" aria-label="Next month">›</button>
    </div>
    <div class="dpyrs"><button type="button" data-yr="-10">−10 years</button><button type="button" data-yr="-1">−1 year</button><button type="button" data-yr="1">+1 year</button><button type="button" data-yr="10">+10 years</button></div>
    <table class="dpgrid" role="presentation"><thead><tr>${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <div class="dpfoot"><span class="dphint">Type a date too: 31.12.2030, 3.2030 or 2030. ↑ ↓ in the box change the day, month or year.</span><button type="button" class="btn small" data-close>Close</button></div>`;
  place();
}

function place(): void {
  if (!pop || !anchor) return;
  // on a phone: a sheet along the bottom of the screen, the field scrolled into view above it
  const sheet = innerWidth <= 600;
  pop.classList.toggle('sheet', sheet);
  if (sheet) {
    pop.style.top = pop.style.left = '';
    const r = anchor.getBoundingClientRect(), room = innerHeight - pop.offsetHeight;
    if (r.bottom > room - 8 || r.top < 0) window.scrollBy({ top: r.bottom - room + 16 });
    return;
  }
  const r = (anchor.closest('.dp') ?? anchor).getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const below = r.bottom + 4 + h <= innerHeight || r.top - 4 - h < 0;
  pop.style.top = `${Math.max(4, below ? r.bottom + 4 : r.top - 4 - h)}px`;
  pop.style.left = `${Math.max(4, Math.min(r.right - w, innerWidth - w - 4))}px`;
}

/** Shows a month in the calendar, the focus on `day` or on the same day of the month as before. */
function show(y: number, m: number, day?: string): void {
  if (!anchor) return;
  const { min, max } = bounds(anchor);
  view = { y, m };
  const dd = Math.min(+(day ?? (focusDay || '0000-00-01')).slice(8, 10), daysIn(y, m));
  const f = `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  focusDay = f < min ? min : f > max ? max : f;
  render();
}

function open(el: HTMLInputElement): void {
  close(false);
  anchor = el;
  const { min, max } = bounds(el), sel = current(el), start = sel ?? (todayIso() < min ? min : todayIso() > max ? max : todayIso());
  focusDay = start;
  view = { y: +start.slice(0, 4), m: +start.slice(5, 7) };
  pop = document.createElement('div');
  pop.className = 'dpop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `Choose a date: ${document.querySelector(`label[for="${el.id}"]`)?.textContent?.trim() ?? 'date'}`);
  document.body.appendChild(pop);
  pop.addEventListener('click', onPopClick);
  pop.addEventListener('change', onPopChange);
  pop.addEventListener('keydown', onPopKey);
  el.parentElement?.querySelector('.dpbtn')?.setAttribute('aria-expanded', 'true');
  render();
  pop.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
}

function close(refocus = true): void {
  if (!pop) return;
  pop.remove(); pop = null;
  const el = anchor; anchor = null;
  el?.parentElement?.querySelector('.dpbtn')?.setAttribute('aria-expanded', 'false');
  if (refocus && el?.isConnected) el.focus();
}

function pick(d: string): void {
  const el = anchor;
  if (!el) return;
  const id = el.id;
  setDateValue(el, d);
  close();
  commit(el);
  // the page may redraw the card the field is in: put the focus back on the new field
  setTimeout(() => { const now = document.getElementById(id); if (now && document.activeElement !== now) now.focus(); }, 0);
}

function onPopClick(e: Event): void {
  // the calendar redraws itself: a click in it must not reach the page's "click outside closes it"
  e.stopPropagation();
  const t = e.target as HTMLElement;
  const day = t.closest<HTMLElement>('[data-day]');
  if (day) { pick(day.dataset.day!); return; }
  const mv = t.closest<HTMLElement>('[data-mv]'), yr = t.closest<HTMLElement>('[data-yr]');
  if (mv || yr) {
    const n = mv ? +mv.dataset.mv! : 12 * +yr!.dataset.yr!;
    const k = view.y * 12 + view.m - 1 + n;
    const { min, max } = bounds(anchor!);
    const y = Math.min(+max.slice(0, 4), Math.max(+min.slice(0, 4), Math.floor(k / 12)));
    show(y, (k % 12 + 12) % 12 + 1);
    pop?.querySelector<HTMLElement>(mv ? `[data-mv="${mv.dataset.mv}"]` : `[data-yr="${yr!.dataset.yr}"]`)?.focus();
    return;
  }
  if (t.closest('[data-close]')) close();
}

function onPopChange(e: Event): void {
  const s = e.target as HTMLSelectElement;
  if (!s.dataset.pick) return;
  e.stopPropagation();
  if (s.dataset.pick === 'm') show(view.y, +s.value); else show(+s.value, view.m);
  pop?.querySelector<HTMLElement>(`[data-pick="${s.dataset.pick}"]`)?.focus();
}

function onPopKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  const t = e.target as HTMLElement;
  if (!t.dataset.day || !anchor) return;
  const { min, max } = bounds(anchor), d = t.dataset.day;
  const dow = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
  const moves: Record<string, () => string> = {
    ArrowLeft: () => stepDate(d, 'd', -1, min, max), ArrowRight: () => stepDate(d, 'd', 1, min, max),
    ArrowUp: () => stepDate(d, 'd', -7, min, max), ArrowDown: () => stepDate(d, 'd', 7, min, max),
    Home: () => stepDate(d, 'd', -dow, min, max), End: () => stepDate(d, 'd', 6 - dow, min, max),
    PageUp: () => stepDate(d, e.shiftKey ? 'y' : 'm', -1, min, max), PageDown: () => stepDate(d, e.shiftKey ? 'y' : 'm', 1, min, max),
  };
  const go = moves[e.key];
  if (!go) return;
  e.preventDefault();
  const n = go();
  show(+n.slice(0, 4), +n.slice(5, 7), n);
  pop?.querySelector<HTMLElement>(`[data-day="${n}"]`)?.focus();
}

let installed = false;
/** Wires every date field on the page, now and later (one set of listeners on the document). */
export function installDatePicker(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('keydown', onKey);
  document.addEventListener('change', onChange, true);
  document.addEventListener('focusout', e => { const t = e.target as HTMLInputElement; if (t.classList?.contains('dpin')) flush(t); });
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLElement>('.dpbtn');
    if (b) {
      const el = document.getElementById(b.dataset.dp!) as HTMLInputElement | null;
      if (!el) return;
      if (anchor === el) { close(); return; }
      if (editable(el)) open(el);
      return;
    }
    if (pop && !pop.contains(t)) close(false);
  });
  // follow the field when the page scrolls; close once it is gone (the form was redrawn)
  const follow = () => { if (!pop) return; if (!anchor?.isConnected) close(false); else place(); };
  window.addEventListener('scroll', follow, true);
  window.addEventListener('resize', follow);
}
