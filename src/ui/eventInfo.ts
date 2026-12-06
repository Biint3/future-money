// What a timeline event does: facts about the day itself and, where it makes sense, the plan re-run
// without it. Pure (no DOM), unit-tested; main.ts renders the result.
import { careerSegments, dayOf, partnerWork, planEnd, run, type Inputs, type PlanEvent, type RunResult, type YearRow } from '../engine';
import { scenarioDiff, type DiffRow } from './compare';
import { retirementView } from './stopWork';
import { countryShort } from './taxNames';
import { fmtDecimal } from './format';

/** A money amount in DKK nominal, and the year row it belongs to (for today's money). */
export interface Amount { dkk: number; row: YearRow }
export type Fact = { text: string; amounts: Amount[] };

export interface EventInfo {
  facts: Fact[];
  /** The other plan and what it is called ("without buying Home 1"). */
  alt: { label: string; diff: DiffRow[]; lastsA: number | null; lastsB: number | null; res: RunResult } | null;
}

const rowOf = (res: RunResult, date: string) => res.years.find(r => r.year === +date.slice(0, 4)) ?? res.years[0];
/** The first full year after the event's year, or the last year. */
const yearAfter = (res: RunResult, date: string) => res.years.find(r => r.year === +date.slice(0, 4) + 1 && r.months >= 12 - 1e-9) ?? res.years.at(-1)!;
const yearBefore = (res: RunResult, date: string) => res.years.find(r => r.year === +date.slice(0, 4) - 1) ?? null;
/** "{0}" placeholders in `text` are filled with formatted amounts by the caller. */
const f = (text: string, ...amounts: Amount[]): Fact => ({ text, amounts });

/** The career step behind a job, break or move event: the one that starts that day. */
export function stepAt(I: Inputs, e: PlanEvent): number {
  const d = dayOf(e.date);
  return I.career.findIndex(c => (e.kind === 'move' ? c.kind === 'move' || (c.kind === 'job' && !!c.country) : e.kind === 'break' ? c.kind === 'break' : c.kind === 'job')
    && Math.max(dayOf(I.startDate), dayOf(c.from)) === d && (e.kind === 'move' || c.name === e.name));
}

/** The partner's break or job change behind a pbreak or pjob event. */
export function partnerStepAt(I: Inputs, e: PlanEvent): number {
  const d = dayOf(e.date);
  return (I.partnerCareer ?? []).findIndex(c => c.kind === (e.kind === 'pbreak' ? 'break' : 'job') && Math.max(dayOf(I.startDate), dayOf(c.from)) === d && c.name === e.name);
}

/** The form control behind an event, for "Edit this": a home's date, a career card, an age field. */
export function editTarget(I: Inputs, e: PlanEvent): string | null {
  const home = I.homes.findIndex(h => h.name === e.name);
  switch (e.kind) {
    case 'buy': return home >= 0 ? `h${home}_buyDate` : null;
    case 'sell': return home >= 0 ? `h${home}_sellDate` : null;
    case 'refi': return home >= 0 ? `h${home}_refiDate` : null;
    case 'job': case 'break': case 'move': { const k = stepAt(I, e); return k >= 0 ? `c${k}_card` : null; }
    case 'retire': return 'f_retireAge';
    case 'pjob': case 'pbreak': { const k = partnerStepAt(I, e); return k >= 0 ? `pc${k}_card` : null; }
    case 'partner': return 'f_partnerRetireAge';
    case 'together': return 'f_partnerFrom';
    case 'payout': return 'f_payoutAge';
    case 'take53': return 'f_take53Date';
    case 'state': return 'f_statePensionAge';
    case 'child': { const i = +e.name.replace(/\D/g, '') - 1; return i >= 0 && i < I.children.length ? `k${i}` : null; }
  }
  return null;
}

export function eventInfo(res: RunResult, e: PlanEvent, real = false): EventInfo {
  const I = res.inputs, row = rowOf(res, e.date), a = e.amounts ?? {};
  const facts: Fact[] = [];
  let alt: { label: string; inputs: Inputs } | null = null;
  const home = I.homes.findIndex(h => h.name === e.name);
  switch (e.kind) {
    case 'buy': {
      facts.push(f('Price {0}; you pay {1} on the day (deposit and buying costs) and borrow {2}.', { dkk: a.price ?? 0, row }, { dkk: a.cashOut ?? 0, row }, { dkk: a.loans ?? 0, row }));
      const y = yearAfter(res, e.date), hy = home >= 0 ? y.homes[home] : null;
      if (hy?.owned) {
        const cost = hy.interest + hy.bidrag + hy.evs + hy.grund + hy.running;
        facts.push(f(`In ${y.year} it costs {0} a month in interest, fees, property taxes and upkeep, plus {1} a month of repayments that build equity.`, { dkk: cost / 12, row: y }, { dkk: hy.principal / 12, row: y }));
      }
      if (home >= 0) alt = { label: `not buying ${e.name}`, inputs: { ...I, homes: I.homes.filter((_, j) => j !== home) } };
      break;
    }
    case 'sell': {
      facts.push(f('You receive {0} after selling costs and repaying the loans.', { dkk: a.net ?? 0, row }));
      facts.push((a.gain ?? 0) > 0.5 ? f('Taxable gain {0}, taxed at year end.', { dkk: a.gain!, row }) : f('The gain is tax-free (or there is none).'));
      if (home >= 0) alt = { label: `keeping ${e.name}`, inputs: { ...I, homes: I.homes.map((h, j) => (j === home ? { ...h, sell: false } : h)) } };
      break;
    }
    case 'refi': {
      facts.push(f('Refinancing costs {0}; the loan continues at the new rate.', { dkk: a.cost ?? 0, row }));
      if (home >= 0) alt = { label: `without refinancing ${e.name}`, inputs: { ...I, homes: I.homes.map((h, j) => (j === home ? { ...h, refi: false } : h)) } };
      break;
    }
    case 'move': {
      facts.push(f(`From ${e.from ?? 'here'} to ${e.name}: income, investments and homes are taxed by ${e.name}'s rules from this day.`));
      if ((a.took53 ?? 0) > 0.5) facts.push(f('Your § 53 A pension, {0}, is paid out the day before you leave, tax-free in Denmark, and invested in the investment account. Its gains count from this value; it no longer pays out from your payout age.', { dkk: a.took53!, row }));
      if ((a.askTax ?? 0) > 0.5) facts.push(f('The tax-advantaged account is closed into the investment account; tax on its gain this year: {0}.', { dkk: a.askTax!, row }));
      if ((a.deferred ?? 0) > 0.5) {
        // the deferral (henstand): repaid from the year of the move on, as the shares are sold
        // the balance is a fixed sum in kroner (no interest, no indexing): its parts as shares of it
        const after = res.years.filter(r => r.year >= row.year), last = res.years.at(-1)!;
        const pct = (x: number) => `${Math.round(x / a.deferred! * 100)}%`;
        const repaid = after.reduce((t, r) => t + r.exitTax, 0), owed = last.exitDeferred, lapsed = Math.max(0, a.deferred! - repaid - owed);
        facts.push(f('Exit tax: you leave with {0} in shares, so their unrealised gain is taxed as if sold: {1}, deferred (henstand). No interest; you repay it as you sell those shares, less any fall in their price since, and what is left lapses once all are sold. Apply with form 04.065 by 1 July of the next year, and file it every year after; moving outside the EU and the Nordic countries needs security for it.', { dkk: a.shares ?? 0, row }, { dkk: a.deferred!, row }));
        facts.push(f(`In this plan, by ${I.endAge}: ${pct(repaid)} of it repaid as the investment account is sold${lapsed > 0.5 ? `, ${pct(lapsed)} lapsed (prices fell, or all those shares were sold)` : ''}, ${pct(owed)} still owed (not counted in net worth). Dividends, which also call for repayments, are not modelled.`));
      } else if ((a.exitTax ?? 0) > 0.5) facts.push(f('Exit tax: you leave with {0} in shares, so their unrealised gain is taxed as if sold: {1}, paid now. You could defer it instead (henstand, under Savings & investing), interest-free.', { dkk: a.shares ?? 0, row }, { dkk: a.exitTax!, row }));
      else if ((a.limit ?? 0) > 0 && (a.shares ?? 0) < a.limit!) facts.push(f('No exit tax: you leave with {0} in shares, under the {1} limit.', { dkk: a.shares ?? 0, row }, { dkk: a.limit!, row }));
      else if ((a.limit ?? 0) > 0) facts.push(f(`No exit tax on your {0} in shares: they have no untaxed gain${I.depotLager >= 1 ? ' (the investment account is taxed on its gains every year)' : ''}.`, { dkk: a.shares ?? 0, row }));
      const b = yearBefore(res, e.date), y = yearAfter(res, e.date);
      if (b && b.gross > 0 && y.gross > 0) facts.push(f(`Income tax: ${Math.round(b.incomeTax / b.gross * 100)}% of gross income in ${b.year}, ${Math.round(y.incomeTax / y.gross * 100)}% in ${y.year}.`));
      const k = stepAt(I, e);
      if (k >= 0) alt = { label: `staying in ${e.from ?? 'the country you leave'}`, inputs: { ...I, career: I.career.filter((_, j) => j !== k) } };
      break;
    }
    case 'job': {
      const b = yearBefore(res, e.date), y = yearAfter(res, e.date);
      if (b && y) facts.push(f(`Salary {0} in ${b.year}, {1} in ${y.year} (yearly, before tax, with a partner's included).`, { dkk: b.salary, row: b }, { dkk: y.salary, row: y }));
      const k = stepAt(I, e);
      if (k >= 0) alt = { label: `without ${e.name}`, inputs: { ...I, career: I.career.filter((_, j) => j !== k) } };
      break;
    }
    case 'break': {
      const k = stepAt(I, e), sg = careerSegments(I, planEnd(I)).find(s => s.step === k && !s.paid);
      if (sg) facts.push(f(`No salary for about ${Math.round((sg.to - sg.from) / 30.44)} months; living costs go on, investing and pension contributions pause.`));
      if (k >= 0) alt = { label: `without ${e.name}`, inputs: { ...I, career: I.career.filter((_, j) => j !== k) } };
      break;
    }
    case 'retire': {
      const rv = retirementView(res);
      if (rv) {
        const y = res.years.find(r => r.year === rv.year)!, b = res.years.find(r => r.age === I.retireAge - 1) ?? y;
        facts.push(f('You stop working with {0} in cash and investments.', { dkk: rv.liquidStart, row: b }));
        const pct = `${(rv.rate * 100).toFixed(1).replace('.', ',')}%`;
        const swr = `${(I.swr * 100).toFixed(1).replace('.', ',')}%`;
        const src = [`{1} of investment withdrawals (${pct} of your investments; your safe withdrawal rate is ${swr})`, rv.pension > 0.5 ? '{2} of pension' : '', rv.statePension > 0.5 ? '{3} of state pension' : ''].filter(Boolean);
        facts.push(f(`In ${rv.year} you spend {0} on living and housing, plus taxes. It comes from ${src.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`,
          { dkk: rv.spending, row: y }, { dkk: rv.withdrawn, row: y }, { dkk: rv.pension, row: y }, { dkk: rv.statePension, row: y }));
        const later = [I.payoutAge > I.retireAge + 1 && I.pension + I.pensionOwn + I.pensionEmployer > 0 ? `pension payouts at ${I.payoutAge}` : '', I.statePensionAge > I.retireAge + 1 && I.statePension > 0 ? `state pension at ${I.statePensionAge}` : ''].filter(Boolean);
        if (later.length) {
          const first = Math.min(...[I.payoutAge, I.statePensionAge].filter(x => x > I.retireAge + 1));
          facts.push(f(`From ${I.retireAge} to ${first} you live on savings and investments alone; ${later.join(' and ')} then lower the withdrawals.`));
        }
        if (I.spendRule === 'guardrails') facts.push(f(`Guardrails: in markets where your investments fall more than 20% below the expected path (the median in Range of outcomes), living and yearly costs are cut by 10% a year, to no less than ${Math.round(I.spendFloor * 100)}% of the plan, and rise again as they recover. Range of outcomes shows how often.`));
        facts.push(f(rv.runsOut === null ? `The money lasts to ${I.endAge} in median markets.` : `The money runs out at ${rv.runsOut} in median markets.`));
      }
      if (I.retireAge + 1 <= I.endAge) alt = { label: 'working one more year', inputs: { ...I, retireAge: I.retireAge + 1 } };
      break;
    }
    case 'pjob': {
      const b = yearBefore(res, e.date), y = yearAfter(res, e.date);
      if (b && y) facts.push(f(`Your partner's salary {0} in ${b.year}, {1} in ${y.year} (yearly, before tax).`, { dkk: b.partnerSalary, row: b }, { dkk: y.partnerSalary, row: y }));
      const k = partnerStepAt(I, e);
      if (k >= 0) alt = { label: `without your partner's ${e.name.toLowerCase()}`, inputs: { ...I, partnerCareer: I.partnerCareer.filter((_, j) => j !== k) } };
      break;
    }
    case 'pbreak': {
      const k = partnerStepAt(I, e), sg = k >= 0 ? careerSegments(partnerWork(I), planEnd(I)).find(s => s.step === k && !s.paid) : undefined;
      if (sg) facts.push(f(`Your partner has no salary for about ${Math.round((sg.to - sg.from) / 30.44)} months; their costs go on and their pension contributions pause.`));
      if (k >= 0) alt = { label: `without your partner's ${e.name.toLowerCase()}`, inputs: { ...I, partnerCareer: I.partnerCareer.filter((_, j) => j !== k) } };
      break;
    }
    case 'partner': {
      const b = yearBefore(res, e.date);
      if (b) facts.push(f(`Their salary was {0} in ${b.year}; from now the household lives on your income, savings and pensions.`, { dkk: b.partnerSalary, row: b }));
      alt = { label: 'your partner working one more year', inputs: { ...I, partnerRetireAge: I.partnerRetireAge + 1 } };
      break;
    }
    case 'together': {
      const y = yearAfter(res, e.date), k = y && y.months > 0 ? 12 / y.months : 1;
      facts.push(f('From today your partner\'s salary, pension and taxes are the household\'s, and so are their own costs: {0} a month and {1} a year (today\'s money).', { dkk: I.partnerLiving, row: res.years[0] }, { dkk: I.partnerYearly, row: res.years[0] }));
      if (I.rentTogether !== I.rent && !I.homes.some(h => h.use === 'home' && (h.ownedNow || h.buyDate <= e.date) && (!h.sell || h.sellDate > e.date))) facts.push(f('Renting, you pay {0} a month together instead of {1} alone.', { dkk: I.rentTogether, row: res.years[0] }, { dkk: I.rent, row: res.years[0] }));
      if ((a.savings ?? 0) > 0) facts.push(f('They bring {0} of savings, added to your cash.', { dkk: a.savings ?? 0, row }));
      if (y && y.partnerSalary > 0) facts.push(f(`In ${y.year} their salary adds about {0} a year before tax.`, { dkk: y.partnerSalary * k, row: y }));
      alt = { label: 'without your partner', inputs: { ...I, partner: false } };
      break;
    }
    case 'child': {
      const i = +e.name.replace(/\D/g, '') - 1;
      facts.push(f(`Costs {0} a month until 18${I.childBenefit !== 'none' ? ', less any child benefit' : ''} (today's money, rising with prices).`, { dkk: I.childCost, row: res.years[0] }));
      if (i >= 0) alt = { label: `without ${e.name.toLowerCase()}`, inputs: { ...I, children: I.children.filter((_, j) => j !== i) } };
      break;
    }
    case 'payout': {
      const y = yearAfter(res, e.date);
      facts.push(f(`Your pension pays {0} in ${y.year}${y.penPayFree > 0.5 ? `, of which {1} tax-free in Denmark (${y.pension53 > 0.5 ? '§ 53 A' : 'aldersopsparing'})` : ''}${y.country !== 'dk' ? `, taxed as pension income in ${countryShort(y.country)}` : y.penPayFree > 0.5 ? ', the rest taxed as personal income' : ', taxed as personal income'}.`, { dkk: y.penPay, row: y }, { dkk: y.penPayFree, row: y }));
      if (y.living + y.housing > 0) facts.push(f(`That covers ${Math.round(Math.min(1, y.penPay / (y.living + y.housing)) * 100)}% of the year's living and housing costs, before tax.`));
      facts.push(f('No comparison: the payouts follow from your pension inputs (payout age and period).'));
      break;
    }
    case 'take53': {
      facts.push(f(`Your § 53 A pension, {0}, is taken out at once and invested in the investment account. ${a.abroad ? 'You live abroad that day, so that country taxes it as a payout.' : 'Tax-free: you live in Denmark that day.'} Its later gains count from this value, and it no longer pays out from your payout age.`, { dkk: a.took ?? 0, row }));
      facts.push(f('No comparison: change the date or the choice under Pension.'));
      break;
    }
    case 'state': {
      const y = rowOf(res, e.date), yearly = a.yearly ?? y.statePen, share = a.share ?? 1;
      if (a.dk && share < 1) facts.push(f(`You get ${Math.round(share * 100)}% of the full folkepension (Danish state pension): ${Math.round((a.months ?? 0) / 12)} years lived in Denmark of the ${fmtDecimal(0.9 * (a.period ?? 0) / 12, 1)} needed (9/10 of the years from 15 to pension age).`));
      const where = y.country === 'es' && a.dk ? ' in Spain, and by Denmark at source (Spain deducts that tax)' : y.country !== 'dk' ? ` in ${countryShort(y.country)}` : '';
      facts.push(f(`${a.dk ? 'Folkepension' : 'State pension'}: {0} a year from ${y.year}, taxed as personal income${where}.`, { dkk: yearly, row: y }));
      if (y.living + y.housing > 0) facts.push(f(`That covers ${Math.round(Math.min(1, yearly / (y.living + y.housing)) * 100)}% of the year's living and housing costs, before tax.`));
      if (y.statePenEs > 0.5) facts.push(f(`With Spain's pension, your state pensions come to {0} in ${y.year}.`, { dkk: y.statePen, row: y }));
      facts.push(f('No comparison: it follows from your state pension inputs.'));
      break;
    }
    case 'esPension': {
      const y = rowOf(res, e.date), n = Math.round((a.months ?? 0) / 12), dk = Math.round((a.abroad ?? 0) / 12);
      facts.push(f(`Spain's contributory pension (pensión de jubilación): {0} a month, paid 14 times a year ({1} a year), rising with prices.`, { dkk: a.monthly ?? 0, row: y }, { dkk: a.yearly ?? 0, row: y }));
      facts.push(f(a.early ? 'It starts at 65 because you have 38½ years of contributions (years lived in Denmark count).' : 'It starts at 67 (65 would need 38½ years of contributions).'));
      if (a.own) facts.push(f(`Your ${n} years in Spain alone earn more than Spain's share counting your ${dk} years lived in Denmark, so those years don't change it.`));
      else if (dk > 0) facts.push(f(`Your ${dk} years lived in Denmark count towards the 15 years needed and the percentage; Spain then pays its share, ${n} of ${n + dk} years (EU rules).`));
      if (a.capped) facts.push(f("That is Spain's maximum pension."));
      facts.push(f('Taxed as income where you live. No comparison: it follows from your work in Spain in the plan.'));
      break;
    }
  }
  if (!alt) return { facts, alt: null };
  const other = run(alt.inputs, { points: true }); // with month ends, to draw it on the chart
  return { facts, alt: { label: alt.label, diff: scenarioDiff(res, other, real), lastsA: res.ranOutRetired, lastsB: other.ranOutRetired, res: other } };
}
