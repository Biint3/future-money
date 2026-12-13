// Home cards in the Housing group: one card per home, the main choices always visible, the
// details (loans, running costs, buying & selling costs) folded behind a one-line summary.
import { dayOf, getTaxSystem, type Home, type Inputs, type RunResult } from '../engine';
import { esc, fmtDate, fmtDecimal, fmtMoney, fmtMoneyExact, unitRate, unitSymbol, type View } from './format';
import { HOME_FIELD_BY_KEY, HOME_PRESETS, HOME_SECTIONS, homeKey, newHome, shown, type HomeSection } from './schema';
import { S, newItemId, pushHistory, save } from './state';
import { byId, commit, fieldHtml, fillControl, readControl, setError } from './inputs';
import { INVEST_TAX, homeResult } from './homeResult';

/** Sections the user has opened, as "<index>:<section id>", kept across re-renders. */
const openSections = new Set<string>();
/** Homes whose loans were filled in for the user when they ticked "I own it today", until they edit them. */
const assumedDebt = new Set<number>();
const pct = (x: number, d = 1) => fmtDecimal(x * 100, d) + '%';
const money = (dkk: number) => fmtMoney(dkk, S.cur, S.inp.eurDkk);
const hid = (i: number, k: string) => `h${i}_${k}`;

/** Share of the price left for a bank loan after the down payment and the realkredit loan. */
export const bankShare = (h: Home) => Math.max(0, 1 - h.downPct - h.mortgagePct);

/** The one-line summary shown on a folded section. */
export function sectionSummary(id: HomeSection['id'], h: Home, I: Inputs): string {
  const T = getTaxSystem(I, h.country), mk = h.country === 'dk' ? 'Realkredit' : 'Mortgage';
  if (id === 'loans') {
    const parts: string[] = [];
    if (h.ownedNow) {
      if (h.mortgageDebt > 0) parts.push(`${mk} ${money(h.mortgageDebt)} at ${pct(h.mortgageRate)} + ${pct(h.bidrag)}${h.country === 'dk' ? ' bidrag' : ' margin'}, ${h.mortgageTerm} yrs left`);
      if (h.bankDebt > 0) parts.push(`bank ${money(h.bankDebt)} at ${pct(h.bankRate)}, ${h.bankTerm} yrs left`);
    } else {
      if (h.mortgagePct > 0) parts.push(`${mk} ${pct(h.mortgagePct, 0)} at ${pct(h.mortgageRate)} + ${pct(h.bidrag)}${h.country === 'dk' ? ' bidrag' : ' margin'}, ${h.mortgageTerm} yrs`);
      if (bankShare(h) > 0) parts.push(`bank loan ${pct(bankShare(h), 0)} at ${pct(h.bankRate)}, ${h.bankTerm} yrs`);
    }
    if (h.rateType === 'variable' && parts.length) parts[0] += `, resets every ${h.resetYears} yr to ≈${pct(h.rateLater)}`;
    if (h.refi) parts.push(`refinanced ${fmtDate(h.refiDate)} to ${pct(h.refiRate)}`);
    return parts.length ? parts.join('\u2002·\u2002') : 'No loans';
  }
  if (id === 'running') {
    const calc = T.propertyTax(h.price, h.price * h.landShare, h.grundPromille, 1, h.use), dkk = h.country === 'dk';
    const pt = { evs: dkk && h.evsYear > 0 && h.use !== 'rental' ? h.evsYear : calc.evs, grund: dkk && h.grundYear > 0 ? h.grundYear : calc.grund };
    const maint = h.price * h.maintenance / 12, monthly = h.ownerCosts + h.utilities + maint + (pt.evs + pt.grund) / 12;
    // to the euro or krone, so the parts match the fields and add up to the total
    const m = (x: number) => `${Math.round(x / unitRate(S.cur, S.inp.eurDkk)).toLocaleString('da-DK')} ${unitSymbol(S.cur)}`;
    const dk = h.country === 'dk';
    const parts: [string, number][] = [[dk ? 'fællesudgifter + insurance' : 'charges + insurance', h.ownerCosts], ['utilities', h.utilities], ['maintenance', maint],
      ...(dk ? [['ejendomsværdiskat', pt.evs / 12], ['grundskyld', pt.grund / 12]] as [string, number][] : [['property tax', (pt.evs + pt.grund) / 12]] as [string, number][])];
    return `≈ ${m(monthly)} a month at today's prices: ${parts.filter(([, x]) => x > 0.5).map(([n, x]) => `${n} ${m(x)}`).join(', ')}. Loan interest and ${dk ? 'bidrag' : 'lender margin'} come on top (under Loans).${imputedNote(h)}`;
  }
  if (id === 'costs') {
    const parts: string[] = [];
    if (!h.ownedNow) {
      const loans = h.price * (h.mortgagePct + bankShare(h));
      parts.push(`${h.country === 'dk' ? 'Tinglysning (registration)' : 'Taxes and fees'} ${money(T.closingCosts(h.price, loans))} + other ${money(h.otherClosing)}`);
    }
    if (h.ownedNow && h.use === 'rental') parts.push(`paid ${money(h.basis > 0 ? h.basis : h.price)}`);
    if (h.sell) parts.push(`selling ${pct(h.sellCostPct)}`);
    return parts.join('\u2002·\u2002') || 'None';
  }
  return '';
}

/** Income tax on an imputed rent: said under running costs, as it is paid on top of them. */
function imputedNote(h: Home): string {
  if (h.country === 'ch' && h.use !== 'rental') return ' No property tax in Zürich, but until 2028 an imputed rent (Eigenmietwert) of about 1,6% of the value a year is taxed as income, and the interest is deductible; from 2029 neither.';
  if (h.country === 'es' && h.use === 'holiday') return ' A second home not let also adds an imputed income of 1,1% of its valor catastral (cadastral value, about 40% of the price; from 2027 1,1–3% by the total of such homes) to your income where you live in Spain (a non-resident pays 19% on it).';
  return '';
}

/** How the buying costs are worked out, by the home's country. */
const BUY_NOTE: Record<Home['country'], string> = {
  dk: 'Tinglysningsafgift (registration fee) is calculated: 1.850 kr + 0,6% of the price, and 1.825 kr + 1,45% of the loans.',
  es: 'ITP (transfer tax) by region: Madrid 6%, Catalonia 10–13% by price, other regions 8%; plus about 1% for notary, registry and gestoría (paperwork agency). A new-build pays IVA (VAT) 10% plus AJD (stamp duty) instead: enter the difference under Other buying costs.',
  us: 'Closing costs of about 3% of the price, lender fees included (a rule of thumb; it varies by state).',
  ch: 'No transfer tax in Zürich (since 2005); notary and land registry 0,1% of the price each, plus 0,2% of the mortgage for the mortgage note (Schuldbrief).',
  flat: 'Buying costs are the percentage set for the other country under Tax.',
};

/** What happens to the gain when the home is sold, by its country and use. */
function saleNote(h: Home): string {
  const own = h.use !== 'rental';
  switch (h.country) {
    case 'es': return (h.use === 'home' ? 'A main home lived in for 3 years: tax-free from 65, or in the share of the proceeds a new main home bought within 2 years before or after takes up (in the plan: one you buy then); otherwise the gain is taxed on the savings scale (19–30%).' : 'The gain is taxed on the savings scale (19–30%).') + ' The seller also pays the plusvalía municipal (local tax), about 1% of the price; a non-resident pays 19% on the gain unless taxed at home.';
    case 'us': return h.use === 'home' ? 'Up to $250.000 of gain on a main home is tax-free (§121); the rest is a long-term capital gain.' : 'The gain is a long-term capital gain (0/15/20%).';
    case 'ch': return 'Property gains tax (Grundstückgewinnsteuer) of 10–40% of the gain, wherever you live: +50% if sold within a year, +25% within two, then lower the longer you own it (−50% after 20 years).' + (h.use === 'home' ? ' Deferred in the share of the proceeds a new home in Switzerland you live in, bought within about 2 years, takes up (in the plan: one you buy then).' : '');
    case 'flat': return own ? 'Assumed tax-free when you live in it.' : 'The gain is taxed as income at the generic income rate.';
    default: return own ? 'The gain is tax-free if you have used it yourself and the plot is under 1.400 m² (parcelhusreglen / sommerhusreglen).' : 'The gain on a let home is taxed as capital income.';
  }
}

function sectionBody(s: HomeSection, h: Home, i: number): string {
  const fields = s.fields.filter(f => shown(f, h) && f.key !== 'name' && f.key !== 'use');
  let extra = '';
  if (s.id === 'loans' && !h.ownedNow) extra = `<p class="note">Bank loan: ${pct(bankShare(h), 0)} of the price, what the down payment and ${h.country === 'dk' ? 'realkredit loan' : 'mortgage'} don't cover.</p>`;
  if (s.id === 'costs' && !h.ownedNow) extra = `<p class="note">${BUY_NOTE[h.country]}</p>`;
  if (s.id === 'costs' && h.sell) extra += `<p class="note">${saleNote(h)}</p>`;
  return fields.map(f => fieldHtml(f, h, hid(i, f.key))).join('') + extra;
}

function card(h: Home, i: number): string {
  const [main, ...rest] = HOME_SECTIONS;
  const nameF = HOME_FIELD_BY_KEY.get('name')!, useF = HOME_FIELD_BY_KEY.get('use')!;
  return `<section class="hcard" aria-label="${esc(h.name)}">
    <div class="hhead">${fieldHtml(nameF, h, hid(i, 'name'))}<button type="button" class="btn small" data-act="remove" data-i="${i}" aria-label="Remove ${esc(h.name)}">Remove</button></div>
    ${fieldHtml(useF, h, hid(i, 'use'))}
    <div class="presets"><span>Typical costs for:</span>${HOME_PRESETS.map(p => `<button type="button" class="btn small" data-act="preset" data-i="${i}" data-p="${p.id}">${esc(p.label)}</button>`).join('')}</div>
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
const RESHAPE: ReadonlySet<keyof Home> = new Set(['ownedNow', 'use', 'sell', 'rateType', 'refi', 'country']);

/** A home's control changed. Returns true when the inputs changed. */
export function homeChanged(i: number, key: keyof Home, el: HTMLInputElement | HTMLSelectElement): boolean {
  const f = HOME_FIELD_BY_KEY.get(key), h = S.inp.homes[i];
  if (!f || !h) return false;
  const r = readControl(f, el);
  if ('msg' in r) { setError(el.id, r.msg); return false; }
  let next: Home = { ...h, [key]: r.v };
  // a home you own today usually still has loans: assume the planned financing until you enter what you owe
  if (key === 'ownedNow' && r.v === true && h.mortgageDebt + h.bankDebt === 0) {
    next = { ...next, mortgageDebt: Math.round(h.price * h.mortgagePct), bankDebt: Math.round(h.price * bankShare(h)) };
    assumedDebt.add(i);
    openSections.add(`${i}:loans`);
  }
  if (key === 'mortgageDebt' || key === 'bankDebt') assumedDebt.delete(i);
  const homes = S.inp.homes.map((x, j) => (j === i ? next : x));
  if (!commit({ ...S.inp, homes }, homeKey(i, key), f, el, r.v)) return false;
  if (RESHAPE.has(key)) renderHomes(); else refreshSummaries(i);
  return true;
}

/** Add / remove buttons and remembering which sections are open. Returns true when the inputs changed. */
export function homeClick(t: HTMLElement): boolean {
  if (t.id === 'addHome') {
    pushHistory('adding a home');
    S.inp = { ...S.inp, homes: [...S.inp.homes, { ...newHome(S.inp), id: newItemId('h') }] }; save();
    renderHomes();
    byId(hid(S.inp.homes.length - 1, 'name'))?.focus();
    return true;
  }
  const pre = t.closest<HTMLElement>('[data-act=preset]');
  if (pre) {
    const i = +pre.dataset.i!, p = HOME_PRESETS.find(x => x.id === pre.dataset.p);
    if (!p || !S.inp.homes[i]) return false;
    pushHistory(`the ${p.label} preset`);
    S.inp = { ...S.inp, homes: S.inp.homes.map((h, j) => (j === i ? { ...h, ...p.set } : h)) }; save();
    renderHomes();
    return true;
  }
  const b = t.closest<HTMLElement>('[data-act=remove]');
  if (b) {
    const i = +b.dataset.i!;
    pushHistory(`removing "${S.inp.homes[i]?.name ?? 'a home'}"`);
    S.inp = { ...S.inp, homes: S.inp.homes.filter((_, j) => j !== i) }; save();
    openSections.clear(); assumedDebt.clear();
    renderHomes();
    return true;
  }
  return false;
}

export function homeToggle(t: HTMLElement): void {
  const sec = t.getAttribute?.('data-sec');
  if (sec && t instanceof HTMLDetailsElement) { if (t.open) openSections.add(sec); else openSections.delete(sec); }
}

/**
 * The live read-out on each card, from the latest run: cash needed at purchase against what you
 * will have, loan-to-value, the first year's monthly cost and what a sale brings in.
 */
export function renderHomeReadouts(res: RunResult, v: View): void {
  const Y = res.years, I = res.inputs;
  I.homes.forEach((h, i) => {
    const box = byId(hid(i, 'read'));
    if (!box) return;
    const first = Y.findIndex(r => r.homes[i]?.owned);
    if (first < 0) { box.innerHTML = '<p>⚠ Not owned at any time in the plan: check the purchase date.</p>'; return; }
    const lines: string[] = [];
    const r0 = Y[first], y0 = r0.homes[i], m = (x: number) => v.money(v.flow(r0, x)), e = (x: number) => v.exact(v.flow(r0, x));
    if (y0.bought) {
      const down = y0.purchasePrice * h.downPct, fees = y0.purchaseCash - down;
      const have = y0.liquidBefore, ok = have >= y0.purchaseCash;
      const sale = res.events.some(ev => ev.kind === 'sell' && ev.date === h.buyDate);
      lines.push(`<b>Cash needed on ${fmtDate(h.buyDate)}:</b> ${m(y0.purchaseCash)} (down payment ${m(down)} + buying costs ${m(fees)}).`);
      lines.push(`${ok ? '✓' : '⚠'} You will have about ${m(have)} in cash and investments that day${sale ? ', including the sale the same day' : ''}${ok ? '.' : ': not enough, the plan goes into overdraft.'}`);
      lines.push(`Loan-to-value at purchase: ${pct(1 - h.downPct, 0)}.`);
    } else if (h.price > 0) {
      lines.push(`Loan-to-value today: ${pct((h.mortgageDebt + h.bankDebt) / h.price, 0)}.`);
      if (assumedDebt.has(i)) lines.push(`⚠ <b>Check what you still owe:</b> ${v.money(h.mortgageDebt + h.bankDebt)} assumed from the planned financing. Enter your loans under Loans (0 if none).`);
      else if (h.mortgageDebt + h.bankDebt === 0) lines.push('No loans entered: the whole value counts as equity.');
    }
    const cost = y0.interest + y0.bidrag + y0.principal + y0.evs + y0.grund + y0.imputedTax + y0.running;
    const parts = [['interest', y0.interest], [h.country === 'dk' ? 'bidrag' : 'lender margin', y0.bidrag], ['repayment', y0.principal], ['property taxes', y0.evs + y0.grund], [h.country === 'ch' ? 'tax on the imputed rent' : 'tax on the imputed income', y0.imputedTax], ['running costs', y0.running]] as const;
    const mo = Math.max(y0.months, 1e-9), whole = mo > 12 - 1e-6;
    lines.push(`<b>${r0.year}${whole ? '' : ` (${fmtDecimal(mo, 1)} months owned)`}, per month:</b> ${e(cost / mo)} (${parts.filter(([, x]) => x > 0).map(([n, x]) => `${n} ${e(x / mo)}`).join(', ')})${y0.rentIncome ? `; rent received ${e(y0.rentIncome / mo)}` : ''}.${y0.interestRelief > 0.5 ? ` After the tax the interest saves${r0.country === 'dk' ? ' (rentefradrag)' : ''}, ${e(y0.interestRelief / mo)}: <b>${e((cost - y0.interestRelief) / mo)}</b>.` : ''}`);
    // value growth, and what it is after inflation (the charts default to today's money)
    const realG = (1 + h.appreciation) / (1 + I.inflation) - 1;
    lines.push(`Value grows ${pct(h.appreciation)} a year${v.real ? `; after ${pct(I.inflation)} inflation that is ${realG >= 0 ? '' : '−'}${pct(Math.abs(realG))} a year in today's money${Math.abs(realG) < 0.0005 ? ', so in the charts only loan repayments raise this home\'s equity' : ''}` : ''}.`);
    const sold = Y.find(r => r.homes[i]?.sold);
    // a sold home's profit or loss below says what the sale brings in
    if (sold && !homeResult(res, i)) lines.push(`<b>Sold on ${fmtDate(h.sellDate)}:</b> you receive ${v.money(v.flow(sold, sold.homes[i].saleNet))} after selling costs and loans.`);
    box.innerHTML = lines.map(l => `<p>${l}</p>`).join('') + resultHtml(res, i, v) + `<p class="note">Amounts in ${v.basisLabel}.</p>`;
  });
}

const signed = (v: View, x: number) => `${x < -0.5 ? '−' : '+'}${v.money(Math.abs(x))}`;
const span = (months: number) => {
  const m = Math.round(months), y = Math.floor(m / 12), r = m % 12;
  return [y ? `${y} year${y === 1 ? '' : 's'}` : '', r ? `${r} month${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ') || 'less than a month';
};

/** What the income tax on a home's imputed rent is called, by its country. */
const IMPUTED_LABEL: Partial<Record<Home['country'], string>> = {
  ch: 'Income tax on the imputed rent (Eigenmietwert)',
  es: 'Income tax on the imputed income (second home)',
};
/** What a tax on the sale is called, by the home's country. */
const SALE_TAX_LABEL: Partial<Record<Home['country'], string>> = {
  ch: 'Property gains tax (Grundstückgewinnsteuer)',
  es: 'Plusvalía municipal (local tax on the sale) and any non-resident tax',
};

/** A sold home: what owning it came to, the price change less every cost, line by line. */
function resultHtml(res: RunResult, i: number, v: View): string {
  // in today's money a price on a day of the year is deflated to that day, not to 1 January
  const I = res.inputs, start = dayOf(I.startDate);
  const R = homeResult(res, i, (r, x) => v.flow(r, x), (r, x, iso) => v.flow(r, x) / (v.real ? Math.pow(1 + I.inflation, Math.max(0, dayOf(iso) - Math.max(start, dayOf(`${r.year}-01-01`))) / 365.25) : 1));
  if (!R) return '';
  const h0 = res.inputs.homes[i];
  const rows: [string, number][] = [
    ['Price change', R.change],
    ['Buying costs', -R.buyCosts], ['Selling costs', -R.sellCosts], [res.inputs.homes[i].country === 'dk' ? 'Interest and bidrag' : 'Interest and lender margin', -R.interest],
    [res.years.some(r => r.country === 'dk' && r.homes[i]?.interestRelief > 0.5) ? 'Tax saved on the interest (rentefradrag)' : 'Tax saved on the interest', R.relief],
    ['Property taxes', -R.taxes], [IMPUTED_LABEL[h0.country] ?? 'Income tax on the imputed rent', -R.imputedTax],
    [SALE_TAX_LABEL[h0.country] ?? 'Tax on the sale', -R.saleTax], ['Running costs and upkeep', -R.running], ['Refinancing', -R.refi], ['Rent received', R.rent],
    ['Loan repaid in cheaper money (inflation)', R.loanInflation],
  ];
  const tone = (x: number) => (x >= 0.5 ? 'pos' : x <= -0.5 ? 'loss' : '');
  const big = (label: string, x: number) => `<div class="pnl"><span>${label}</span><b class="${tone(x)}">${signed(v, x)}</b></div>`;
  const h = res.inputs.homes[i], lines: string[] = [];
  // Renting is the real alternative for a home you live in: the rent would be paid anyway, so lead with that comparison.
  const vsRent: string[] = [];
  if (R.rentInstead > 0.5) {
    const d = R.vsRenting, plain = R.result + R.rentInstead;
    vsRent.push(big('Compared with renting and investing', d));
    vsRent.push(`<p>Renting instead at your rent under Housing (${v.money(R.rentInstead)} over the time), you would invest ${R.fromToday ? 'your equity in the home' : 'the cash put in at purchase'} and, each month, what owning costs above the rent${R.relief > 0.5 ? ' (after the tax saved on the interest)' : ''}, at ${pct(R.investReturn)} a year (your stock return less ${pct(INVEST_TAX, 0)} tax). On ${fmtDate(h.sellDate)} that comes to ${v.money(R.renterHas)}, against ${v.money(R.gotBack - R.rent - R.relief)} from the sale: buying comes out ${v.money(Math.abs(d))} ${d >= 0 ? 'better' : 'worse'}.</p>`);
    vsRent.push(`<p class="note">Assumed: the home's price grows ${pct(h.appreciation)} a year and stocks return ${pct(res.inputs.eqReturn)}; both move this comparison most. Without the investing, just the rent: buying comes out ${v.money(Math.abs(plain))} ${plain >= 0 ? 'better' : 'worse'}.</p>`);
  }
  lines.push(...vsRent);
  lines.push(big(R.rentInstead > 0.5 ? 'Profit or loss on the home itself (the rent you save not counted)' : 'Profit or loss on this home', R.result));
  lines.push(`<p>${R.fromToday ? `Owned from today to ${fmtDate(h.sellDate)}` : `Bought ${fmtDate(h.buyDate)}, sold ${fmtDate(h.sellDate)}`} (${span(R.months)}). You put in ${v.money(R.putIn)} (${R.fromToday ? 'your equity in it today' : 'the cash at purchase'} and every payment on it) and get ${v.money(R.gotBack)} back from ${['the sale', R.rent > 0.5 ? 'the rent' : '', R.relief > 0.5 ? 'the tax the interest saved' : ''].filter(Boolean).join(R.rent > 0.5 && R.relief > 0.5 ? ', ' : ' and ').replace(/, ([^,]*)$/, ' and $1')}. Price ${v.money(R.bought)} → ${v.money(R.sold)}.</p>`);
  lines.push(`<p class="hresh">Where it comes from:</p><ul class="hres">${rows.filter(([, x], k) => k === 0 || Math.abs(x) > 0.5).map(([n, x]) => `<li><span>${n}</span><span>${signed(v, x)}</span></li>`).join('')}<li class="tot"><span>Profit or loss</span><span>${signed(v, R.result)}</span></li></ul>`);
  const notes = ['Repayments are part of what you put in but not a cost: the sale gets them back, as it repays less loan.'];
  if (h.country === 'dk' && h.use !== 'rental' && !(h.evsYear > 0) && R.taxes > 0.5) notes.push('The property taxes are worked out from the price, as if the public valuation matched it; valuations are often well below the price, so they may run high. The sales prospectus gives the real amounts (ejendomsværdiskat, grundskyld): enter them under Running costs.');
  if (R.taxableGain > 0.5) notes.push(`A gain of ${v.money(R.taxableGain)} is taxed as income in ${R.to}, not counted here.`);
  else if (R.change > 0.01 * R.bought && R.saleTax <= 0.5) { notes.push(h.use === 'home' && h.country === 'dk' ? 'The gain is tax-free: the parcelhusregel (the home you live in).' : 'The gain is not taxed in this plan.'); }
  if (R.relief > 0.5) notes.push(`The tax saved is ${pct(R.relief / R.interest, 0)} of the interest: ${res.years.some(r => r.country === 'dk') ? 'in Denmark the rentefradrag (interest deduction) is worth your kommune tax rate, plus 8% on the first 50.000 kr a year (100.000 kr for a married couple)' : 'interest deducted from your income tax'}.`);
  else if (R.interest > 0.5) notes.push('The interest saved no income tax in this plan.');
  return lines.join('') + notes.map(n => `<p class="note">${n}</p>`).join('');
}
