// In a scenario, the form shows what differs from the baseline: a "Baseline: X ↺" chip under each
// changed input (and each changed field of a home or work change), a count on each group, badges on
// items the scenario adds, stubs for baseline items it leaves out, and today's figures read-only.
// Drawn over the rendered form after every change; it leaves the form as it was on the baseline.
import type { CareerStep, Home } from '../engine';
import { esc } from './format';
import { byId } from './inputs';
import { S, inScenario } from './state';
import { BASE, TODAY_HOME_KEYS, changedKeys, childChanges, findScenario, itemChanges, removedItems, sharedKeys, type ListKey } from './scenarios';
import { CAREER_FIELD_BY_KEY, FIELD_BY_KEY, GROUPS, HOME_FIELD_BY_KEY, labelOf, type Field } from './schema';
import { valueText, type Revert } from './scenarioText';
import { adopt, onlyChanges, revert as revertChange, sayInBar, showPlan } from './scenarioBar';
const DEC = 'sbdec';

/** Inserts a decoration into a field's box: after its error box, before its help line. */
function place(box: Element, html: string): void {
  const help = box.querySelector(':scope > .fhelp');
  if (help) help.insertAdjacentHTML('beforebegin', html); else box.insertAdjacentHTML('beforeend', html);
}

/** "Use in baseline": the same change made the baseline's too. `data` is the reset button's, e.g. data-rk="x". */
const adoptBtn = (label: string, data: string, text = 'Use in baseline') =>
  `<button type="button" class="chipb adopt" ${data.replace(/^data-r/, 'data-a')} title="Make this the baseline's too: every scenario that doesn't change it follows" aria-label="${esc(text)}: ${esc(label)}">${esc(text)}</button>`;

const chipHtml = (label: string, was: string, data: string) =>
  `<div class="${DEC} chiprow"><button type="button" class="chipb" ${data} aria-label="Reset ${esc(label)} to the baseline, ${esc(was)}">Baseline: ${esc(was)} ↺</button>${adoptBtn(label, data)}</div>`;

function markChanged(id: string, label: string, was: string, data: string): void {
  const el = document.getElementById(id), box = el?.closest('.f, .chk');
  if (!el || !box) return;
  box.classList.add('chg');
  // a tag in the label: the row's colour is not the only sign
  box.querySelector(':scope > label')?.insertAdjacentHTML('beforeend', `<span class="${DEC} chgtag"><span class="vh">, </span>Changed</span>`);
  place(box, chipHtml(label, was, data));
}

/**
 * Read-only: a value that is the baseline's in every scenario. Text boxes are readonly; selects and
 * tick boxes are aria-disabled (still focusable, with the note read out) and their changes refused.
 * `note`: the id of the note that explains it.
 */
function lock(id: string, note?: string, why?: string): void {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null, box = el?.closest('.f, .chk');
  if (!el || !box) return;
  box.classList.add('lock');
  el.dataset.locked = '1';
  if (el instanceof HTMLSelectElement || (el as HTMLInputElement).type === 'checkbox') el.setAttribute('aria-disabled', 'true'); else (el as HTMLInputElement).readOnly = true;
  if (why) place(box, why);
  if (note) { el.dataset.desc = el.getAttribute('aria-describedby') ?? ''; el.setAttribute('aria-describedby', `${el.dataset.desc} ${note}`.trim()); }
}

function clear(): void {
  document.querySelectorAll(`#fields .${DEC}`).forEach(e => e.remove());
  document.querySelectorAll('#fields .chg, #fields .lock').forEach(e => e.classList.remove('chg', 'lock'));
  document.querySelectorAll<HTMLInputElement>('#fields [data-locked]').forEach(e => {
    e.readOnly = false; e.removeAttribute('aria-disabled'); e.removeAttribute('title'); delete e.dataset.locked;
    if (e.dataset.desc !== undefined) { if (e.dataset.desc) e.setAttribute('aria-describedby', e.dataset.desc); else e.removeAttribute('aria-describedby'); delete e.dataset.desc; }
  });
  document.querySelectorAll<HTMLElement>('#fields [data-sbhide]').forEach(e => { e.hidden = false; delete e.dataset.sbhide; });
}

// (already hidden ones, such as another country's settings, are left as they are)
const hide = (el: Element | null | undefined) => { if (el instanceof HTMLElement && !el.hidden) { el.hidden = true; el.dataset.sbhide = '1'; } };

/** What marks a change in the form: a changed input, an added item, a removed one's stub. */
const MARK = '.chg, .addbadge, .stub';
/**
 * "Only the changes": hides everything in a box that shows no change. Headings (group and country
 * summaries, a card's name) and the decorations stay; a changed input or an added card stays whole.
 */
function prune(box: Element, keep: Element | null): void {
  if (box instanceof HTMLDetailsElement) box.open = true;
  for (const c of [...box.children]) {
    // the row being edited stays, even once it is back to the baseline's, so the focus is not lost
    if (keep && c.contains(keep)) { if (c !== keep) prune(c, keep); continue; }
    if (c.matches('summary, .hhead') || (c.matches(`.${DEC}`) && !c.matches('.locknote'))) continue;
    if (c.matches('.chg') || (c.matches('.hcard') && c.querySelector(':scope > .addrow'))) continue;
    if (c.matches('.f, .chk')) { if (!c.querySelector('.addbadge')) hide(c); continue; }
    if (c.querySelector(MARK)) prune(c, keep); else hide(c);
  }
}

const LIST = {
  homes: { prefix: 'h', fields: HOME_FIELD_BY_KEY as Map<string, Field<unknown>>, box: 'homes', noun: 'home' },
  career: { prefix: 'c', fields: CAREER_FIELD_BY_KEY as Map<string, Field<unknown>>, box: 'career', noun: 'work change' },
  partnerCareer: { prefix: 'pc', fields: CAREER_FIELD_BY_KEY as Map<string, Field<unknown>>, box: 'pcareer', noun: "partner's work change" },
} as const;

let lastOpened: string | null = null;

export function decorateForm(): void {
  const keep = document.activeElement?.closest('#fields .f, #fields .chk') ?? null;
  clear();
  const s = findScenario(S.scen, S.scen.active);
  if (!s || !inScenario()) { lastOpened = null; return; }
  const B = S.base, I = S.inp, cur = S.cur, r = B.eurDkk;
  const changed = new Set<string>(changedKeys(B, s));
  for (const k of changed) {
    const f = FIELD_BY_KEY.get(k)!;
    markChanged('f_' + k, labelOf(f, I), valueText(f, B[k as keyof typeof B], cur, r), `data-rk="${k}"`);
  }
  // today's figures: read-only, explained once per group (on its first such field)
  const noted = new Map<Element, string>();
  for (const k of sharedKeys(B)) {
    const g = document.getElementById('f_' + k)?.closest('#fields > details');
    if (!g) continue;
    const first = !noted.has(g);
    if (first) noted.set(g, `lk_${k}`);
    lock('f_' + k, noted.get(g), first ? `<p class="${DEC} locknote" id="lk_${k}">From the baseline: today's figures${k === 'birthDate' || k === 'partnerBirth' ? ' and dates of birth' : ''} are the same in every scenario. <button type="button" class="linkb" data-golock="f_${k}">Edit in the baseline</button></p>` : undefined);
    document.getElementById('f_' + k)?.setAttribute('title', 'The same in every scenario: edit it in the baseline');
  }

  const counts = new Map<number, number>();
  GROUPS.forEach((g, gi) => counts.set(gi, g.fields.filter(f => changed.has(f.key)).length));
  const add = (pred: (gi: number) => boolean, n: number) => GROUPS.forEach((g, gi) => { if (pred(gi)) counts.set(gi, counts.get(gi)! + n); });

  for (const list of ['homes', 'career', 'partnerCareer'] as ListKey[]) {
    const L = LIST[list], items = (I[list] ?? []) as (Home | CareerStep)[];
    let n = 0;
    items.forEach((x, i) => {
      const c = itemChanges(B, s, list, x.id), id = (k: string) => `${L.prefix}${i}_${k}`;
      const card = document.getElementById(id('name'))?.closest('.hcard');
      if (!card) return;
      if (c.added) {
        n++;
        card.querySelector('.hhead')?.insertAdjacentHTML('afterend', `<div class="${DEC} addrow"><p class="addbadge">Added in this scenario</p>${adoptBtn(x.name, `data-ri="${list}:${x.id}"`, 'Add to the baseline')}</div>`);
        return;
      }
      n += c.fields.length;
      const b = ((B[list] ?? []) as (Home | CareerStep)[]).find(y => y.id === x.id) as unknown as Record<string, unknown>;
      for (const k of c.fields) {
        const f = L.fields.get(k);
        if (f) markChanged(id(k), `${x.name}, ${labelOf(f, x).toLowerCase()}`, valueText(f, b[k], cur, r), `data-ri="${list}:${x.id}:${k}"`);
      }
      if (list === 'homes' && (x as Home).ownedNow) {
        const nid = `lkh_${i}`;
        card.querySelector('.hhead')?.insertAdjacentHTML('afterend', `<p class="${DEC} locknote" id="${nid}">Value and loans today come from the baseline. To sell it in this scenario, set a sale date.</p>`);
        for (const k of [...TODAY_HOME_KEYS, 'ownedNow']) lock(id(k), nid);
        hide(card.querySelector('[data-act=remove]'));
      }
    });
    const gone = removedItems(B, s, list) as (Home | CareerStep)[];
    n += gone.length;
    if (gone.length) byId(L.box)?.insertAdjacentHTML('beforeend', gone.map(x => `<div class="${DEC} stub"><span><b>${esc(x.name)}</b>: removed in this scenario</span><span class="stubb"><button type="button" class="btn small" data-ri="${list}:${x.id}">Bring it back</button>${adoptBtn(x.name, `data-ri="${list}:${x.id}"`, 'Remove from the baseline')}</span></div>`).join(''));
    add(gi => (list === 'homes' ? !!GROUPS[gi].homes : list === 'career' ? !!GROUPS[gi].career : !!GROUPS[gi].partnerCareer), n);
  }

  // children: those born by today are the same in every scenario
  const kids = childChanges(B, s);
  I.children.forEach((d, i) => {
    if (d <= I.startDate) { lock(`k${i}`, undefined, `<p class="${DEC} locknote">Born by today: the same in every scenario.</p>`); hide(document.querySelector(`[data-kid-rm="${i}"]`)); }
    else if (kids.add.includes(d)) document.getElementById(`k${i}`)?.closest('.f')?.insertAdjacentHTML('beforeend', `<div class="${DEC} addrow"><p class="addbadge">Added in this scenario</p>${adoptBtn('the child', `data-rc="${d}"`, 'Add to the baseline')}</div>`);
  });
  if (kids.remove.length) byId('kids')?.insertAdjacentHTML('beforeend', kids.remove.map(d => `<div class="${DEC} stub"><span>Child born <b>${esc(valueText({ kind: 'date' } as Field<unknown>, d, cur, r))}</b>: removed in this scenario</span><span class="stubb"><button type="button" class="btn small" data-rc="${d}">Bring it back</button>${adoptBtn('the child', `data-rc="${d}"`, 'Remove from the baseline')}</span></div>`).join(''));
  add(gi => !!GROUPS[gi].children, kids.add.length + kids.remove.length);

  // on switching to a scenario, the groups it changes open (later redraws leave them as you set them)
  const opening = s.id !== lastOpened;
  lastOpened = s.id;
  document.querySelectorAll<HTMLElement>('#fields > details > summary').forEach((sum, gi) => {
    const n = counts.get(gi) ?? 0;
    if (n) sum.insertAdjacentHTML('beforeend', `<span class="${DEC} gchg"><span class="vh">, </span>${n} changed</span>`);
    if (n && opening) sum.parentElement?.setAttribute('open', '');
  });
  if (onlyChanges()) document.querySelectorAll('#fields > details').forEach(g => { if (g.querySelector(MARK) || (keep && g.contains(keep))) prune(g, keep); else hide(g); });
}

/** Opens the form where a change is (its group, country card) and puts the focus on its input. */
export function goToChange(r: Revert): void {
  let el: HTMLElement | null;
  if (r.kind === 'input') el = document.getElementById('f_' + r.key);
  else if (r.kind === 'item') {
    const i = (S.inp[r.list] as { id?: string }[]).findIndex(x => x.id === r.id);
    // a removed item: its stub's "Bring it back"
    el = i >= 0 ? document.getElementById(`${LIST[r.list].prefix}${i}_${r.field ?? 'name'}`)
      : document.querySelector<HTMLElement>(`#${LIST[r.list].box} [data-ri="${CSS.escape(`${r.list}:${r.id}`)}"]`);
  } else {
    const i = S.inp.children.indexOf(r.date);
    el = i >= 0 ? document.getElementById(`k${i}`) : document.querySelector<HTMLElement>(`[data-rc="${CSS.escape(r.date)}"]`);
  }
  if (!el) return;
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  // a setting this plan does not use (another country's) is hidden: its group's heading instead
  const to = el.offsetParent ? el : el.closest('#fields > details')?.querySelector<HTMLElement>(':scope > summary');
  if (!to) return;
  // on a touch screen, focusing a text box would open the keyboard: the row gets the focus instead
  const row = to === el ? el.closest<HTMLElement>('.f, .chk') : null;
  if (row && matchMedia('(pointer: coarse)').matches && el instanceof HTMLInputElement && el.type !== 'checkbox') {
    row.tabIndex = -1;
    row.scrollIntoView({ block: 'center' });
    row.focus({ preventScroll: true });
    return;
  }
  to.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  to.focus({ preventScroll: true });
}

/** Clicks on the chips, stubs and "Edit it there". Returns true when it handled the click. */
export function scenarioFormClick(t: HTMLElement): boolean {
  const go = t.closest<HTMLElement>('[data-golock]');
  if (go) {
    const id = go.dataset.golock!;
    showPlan(BASE);
    sayInBar("Now editing the baseline: today's figures are shared by every scenario.");
    const el = document.getElementById(id);
    el?.closest('details')?.setAttribute('open', '');
    el?.focus();
    return true;
  }
  const ak = t.closest<HTMLElement>('[data-ak]');
  if (ak) {
    const k = ak.dataset.ak!, f = FIELD_BY_KEY.get(k);
    adopt({ kind: 'input', key: k as never }, f ? labelOf(f, S.inp) : k);
    document.getElementById('f_' + k)?.focus();
    return true;
  }
  const ai = t.closest<HTMLElement>('[data-ai]');
  if (ai) {
    const [list, id, field] = ai.dataset.ai!.split(':') as [ListKey, string, string | undefined];
    const name = ([...S.inp[list], ...S.base[list]] as { id?: string; name: string }[]).find(x => x.id === id)?.name ?? LIST[list].noun;
    const f = field ? LIST[list].fields.get(field) : undefined;
    adopt({ kind: 'item', list, id, field }, field ? `${name}, ${f ? labelOf(f, S.inp).toLowerCase() : field}` : name);
    const i = (S.inp[list] as { id?: string }[]).findIndex(x => x.id === id);
    if (i >= 0) document.getElementById(`${LIST[list].prefix}${i}_${field ?? 'name'}`)?.focus();
    return true;
  }
  const ac = t.closest<HTMLElement>('[data-ac]');
  if (ac) {
    adopt({ kind: 'child', date: ac.dataset.ac! }, 'the child');
    return true;
  }
  const rk = t.closest<HTMLElement>('[data-rk]');
  if (rk) {
    const k = rk.dataset.rk!, f = FIELD_BY_KEY.get(k);
    revertChange({ kind: 'input', key: k as never }, f ? labelOf(f, S.inp) : k);
    document.getElementById('f_' + k)?.focus();
    return true;
  }
  const ri = t.closest<HTMLElement>('[data-ri]');
  if (ri) {
    const [list, id, field] = ri.dataset.ri!.split(':') as [ListKey, string, string | undefined];
    const name = (S.base[list] as { id?: string; name: string }[]).find(x => x.id === id)?.name ?? LIST[list].noun;
    revertChange({ kind: 'item', list, id, field }, field ? `${name}, ${field}` : name);
    const i = (S.inp[list] as { id?: string }[]).findIndex(x => x.id === id);
    if (i >= 0) document.getElementById(`${LIST[list].prefix}${i}_${field ?? 'name'}`)?.focus();
    return true;
  }
  const rc = t.closest<HTMLElement>('[data-rc]');
  if (rc) {
    revertChange({ kind: 'child', date: rc.dataset.rc! }, 'the child');
    return true;
  }
  return false;
}

/** A change or click on a locked control (aria-disabled select or tick box): refused. Returns true when refused. */
export function lockedControl(t: HTMLElement): boolean {
  return t instanceof HTMLElement && t.dataset.locked === '1' && t.getAttribute('aria-disabled') === 'true';
}
