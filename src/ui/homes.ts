// Home cards in the Housing group: one card per home, the main choices always visible, the
// details (loans, running costs, buying & selling costs) folded behind a one-line summary.
import { getTaxSystem, type Home, type Inputs } from '../engine';
import { esc, fmtDecimal, fmtMoney } from './format';
import { HOME_FIELD_BY_KEY, HOME_SECTIONS, HOME_USES, homeKey, newHome, shown, type HomeSection } from './schema';
import { S, pushHistory, save } from './state';
import { byId, commit, fieldHtml, fillControl, readControl, setError } from './inputs';

/** Sections the user has opened, as "<index>:<section id>", kept across re-renders. */
const openSections = new Set<string>();
const pct = (x: number, d = 1) => fmtDecimal(x * 100, d) + '%';
const money = (dkk: number) => fmtMoney(dkk, S.cur, S.inp.eurDkk);
const hid = (i: number, k: string) => `h${i}_${k}`;

/** Share of the price left for a bank loan after the down payment and the realkredit loan. */
export const bankShare = (h: Home) => Math.max(0, 1 - h.downPct - h.mortgagePct);

/** The one-line summary shown on a folded section. */
export function sectionSummary(id: HomeSection['id'], h: Home, I: Inputs): string {
  const T = getTaxSystem(I);
  if (id === 'loans') {
    const parts: string[] = [];
    if (h.ownedNow) {
      if (h.mortgageDebt > 0) parts.push(`Realkredit ${money(h.mortgageDebt)} at ${pct(h.mortgageRate)} + ${pct(h.bidrag)} bidrag, ${h.mortgageTerm} yrs left`);
      if (h.bankDebt > 0) parts.push(`bank ${money(h.bankDebt)} at ${pct(h.bankRate)}, ${h.bankTerm} yrs left`);
    } else {
      if (h.mortgagePct > 0) parts.push(`Realkredit ${pct(h.mortgagePct, 0)} at ${pct(h.mortgageRate)} + ${pct(h.bidrag)} bidrag, ${h.mortgageTerm} yrs`);
      if (bankShare(h) > 0) parts.push(`bank loan ${pct(bankShare(h), 0)} at ${pct(h.bankRate)}, ${h.bankTerm} yrs`);
    }
    return parts.length ? parts.join(' · ') : 'No loans';
  }
  if (id === 'running') {
    const pt = T.propertyTax(h.price, h.price * h.landShare, h.grundPromille, 1, h.use);
    const monthly = h.ownerCosts + h.utilities + (h.price * h.maintenance + pt.evs + pt.grund) / 12;
    return `≈ ${money(monthly)} a month incl. property taxes, at today's prices`;
  }
  if (id === 'costs') {
    const parts: string[] = [];
    if (!h.ownedNow) {
      const loans = h.price * (h.mortgagePct + bankShare(h));
      parts.push(`Tinglysning (registration) ${money(T.closingCosts(h.price, loans))} + other ${money(h.otherClosing)}`);
    }
    if (h.ownedNow && h.use === 'rental') parts.push(`paid ${money(h.basis > 0 ? h.basis : h.price)}`);
    if (h.sell) parts.push(`selling ${pct(h.sellCostPct)}`);
    return parts.join(' · ') || 'None';
  }
  return '';
}

function sectionBody(s: HomeSection, h: Home, i: number): string {
  const fields = s.fields.filter(f => shown(f, h) && f.key !== 'name' && f.key !== 'use');
  let extra = '';
  if (s.id === 'loans' && !h.ownedNow) extra = `<p class="note">Bank loan: ${pct(bankShare(h), 0)} of the price, what the down payment and realkredit loan don't cover.</p>`;
  if (s.id === 'costs' && !h.ownedNow) extra = '<p class="note">Tinglysningsafgift (registration fee) is calculated: 1.850 kr + 0,6% of the price, and 1.825 kr + 1,45% of the loans.</p>';
  if (s.id === 'costs' && h.sell) extra += `<p class="note">${h.use === 'rental' ? 'The gain on a let home is taxed as capital income.' : 'The gain is tax-free if you have used it yourself and the plot is under 1.400 m² (parcelhusreglen / sommerhusreglen).'}</p>`;
  return fields.map(f => fieldHtml(f, h, hid(i, f.key))).join('') + extra;
}

function card(h: Home, i: number): string {
  const [main, ...rest] = HOME_SECTIONS;
  const nameF = HOME_FIELD_BY_KEY.get('name')!, useF = HOME_FIELD_BY_KEY.get('use')!;
  return `<section class="hcard" aria-label="${esc(h.name)}">
    <div class="hhead">${fieldHtml(nameF, h, hid(i, 'name'))}<button type="button" class="btn small" data-act="remove" data-i="${i}" aria-label="Remove ${esc(h.name)}">Remove</button></div>
    ${fieldHtml(useF, h, hid(i, 'use'))}
    ${sectionBody(main, h, i)}
    <div class="hread" id="${hid(i, 'read')}"></div>
    ${rest.map(s => `<details data-sec="${i}:${s.id}" ${openSections.has(`${i}:${s.id}`) ? 'open' : ''}><summary><b>${esc(s.title)}</b><span class="hsum" id="${hid(i, 'sum_' + s.id)}">${esc(sectionSummary(s.id, h, S.inp))}</span></summary>${sectionBody(s, h, i)}</details>`).join('')}
  </section>`;
}

function fillCard(h: Home, i: number): void {
  for (const s of HOME_SECTIONS) for (const f of s.fields) if (shown(f, h)) fillControl(f, h[f.key], hid(i, f.key));
}

export function renderHomes(): void {
  const box = byId('homes');
  if (!box) return;
  const H = S.inp.homes;
  box.innerHTML = H.length ? H.map(card).join('') : '<p class="note">No homes: you pay rent for the whole plan. Add one you own today or plan to buy.</p>';
  H.forEach(fillCard);
}

function refreshSummaries(i: number): void {
  const h = S.inp.homes[i];
  for (const s of HOME_SECTIONS.slice(1)) { const el = byId(hid(i, 'sum_' + s.id)); if (el) el.textContent = sectionSummary(s.id, h, S.inp); }
}

/** These change which fields a card shows, so the card is redrawn. */
const RESHAPE: ReadonlySet<keyof Home> = new Set(['ownedNow', 'use', 'sell']);

/** A home's control changed. Returns true when the inputs changed. */
export function homeChanged(i: number, key: keyof Home, el: HTMLInputElement | HTMLSelectElement): boolean {
  const f = HOME_FIELD_BY_KEY.get(key), h = S.inp.homes[i];
  if (!f || !h) return false;
  const r = readControl(f, el);
  if ('msg' in r) { setError(el.id, r.msg); return false; }
  const homes = S.inp.homes.map((x, j) => (j === i ? { ...x, [key]: r.v } : x));
  if (!commit({ ...S.inp, homes }, homeKey(i, key), f, el, r.v)) return false;
  if (RESHAPE.has(key)) renderHomes(); else refreshSummaries(i);
  return true;
}

/** Add / remove buttons and remembering which sections are open. Returns true when the inputs changed. */
export function homeClick(t: HTMLElement): boolean {
  if (t.id === 'addHome') {
    pushHistory();
    S.inp = { ...S.inp, homes: [...S.inp.homes, newHome(S.inp)] }; save();
    renderHomes();
    byId(hid(S.inp.homes.length - 1, 'name'))?.focus();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-act=remove]');
  if (b) {
    const i = +b.dataset.i!;
    pushHistory();
    S.inp = { ...S.inp, homes: S.inp.homes.filter((_, j) => j !== i) }; save();
    openSections.clear();
    renderHomes();
    return true;
  }
  return false;
}

export function homeToggle(t: HTMLElement): void {
  const sec = t.getAttribute?.('data-sec');
  if (sec && t instanceof HTMLDetailsElement) { if (t.open) openSections.add(sec); else openSections.delete(sec); }
}
