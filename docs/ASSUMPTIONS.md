# Assumptions register

Every rule, rate and modelling choice the projection depends on, with its status, where it lives in the code, its
source, when it was last checked and when to check it again. Figures and full sources are in `docs/RATES.md`; this
file is the checklist for keeping them current. Last full review: **2026-12-06**.

**Status**
- **Law**: in force, from the statute or the authority's own page.
- **Law (excerpt)**: in force, but read only through search results; the primary page (boe.es, skat.dk, AEAT,
  seg-social.es, borger.dk) could not be fetched when checked. Confirm against the primary source at the next review.
- **Pending**: agreed or announced, not yet law. Said so in the code and the UI.
- **Ruling**: the tax authority's practice (binding rulings, guidance), not statute; may change without a new law.
- **Unverified**: an estimate or rule of thumb. Marked `[UNVERIFIED]` in the code.
- **Choice**: a modelling simplification of ours; not a legal claim.

## How to recheck

1. Go through the calendar below; for each due item open the source named in `docs/RATES.md`.
2. A changed rate for a new income year goes in a new dated file (`tax/dk/rates-YYYY.ts`, `tax/es/rates-YYYY.ts`);
   don't edit old years. A rule change goes in the engine with a test computed by hand from the rule.
3. Update the row here (status, last checked) and the row in `docs/RATES.md`; run `npm test && npm run typecheck`.
4. Pending items: when they pass, change the status, drop the "not law yet" wording in code and UI
   (`ASK_CAP_PENDING` in `src/ui/schema.ts`, the Rules tab in `src/ui/panels.ts`).

## Calendar

| When | What to check |
|---|---|
| Each autumn (Sept–Nov), for the next year | Danish income year: brackets, personfradrag, fradrag, aktieindkomst, ASK cap, ratepension and aldersopsparing caps, ejendomsværdiskat thresholds, child benefit, folkepension rates (skat.dk, borger.dk, themis.dk "Oversigt over beløbsgrænser") |
| February 2027 | The ASK bill (cap 2027–2029, deposits basis from 2028): passed as agreed? (D1) |
| December–January | Spain: Ley de Presupuestos or a decree on IRPF and pensions; pension revaluation (CPI) and the maximum pension for the new year (S12) |
| January–March | Spain: the Orden de cotización (maximum and minimum bases, solidarity rates) (S6, S13) |
| Each spring | Spain's regions: Madrid's announced 0,5-point IRPF cut for 2027 (S2); Catalonia's budget (IRPF and wealth tax scales) (S3, S8) |
| Each June–July | Spain's solidarity tax (ITSGF): still in force for the year? (S9) Modelo 718 filed in July |
| Any time | Denmark–Spain tax treaty: still none? (X1). New DGT rulings on Danish pensions (S5, S10). Folkepension age law (D9) |

## Denmark

| ID | Assumption | Status | Code | Last checked | Recheck |
|---|---|---|---|---|---|
| D1 | ASK cap 257.300 / 334.300 / 514.600 kr for 2027–2029, measured on deposits from 2028 | Pending (bill expected February 2027) | `tax/dk/rates-2026.ts`, `ASK_CAP_PENDING` | 2026-12-06 | February 2027 |
| D2 | 2026 and 2027 brackets, personfradrag, AM-bidrag, beskæftigelsesfradrag, jobfradrag, aktieindkomst, PAL-skat, pension caps: each year's own amounts, the law as it stands | Law (2027 read through search results; three amounts secondary) | `tax/dk/rates-2026.ts`, `rates-2027.ts`, `rates.ts` | 2026-12-21 | Each autumn |
| D2b | The tax reform agreed on 12 November 2026 (mellemskat limit 673.900 kr and share income limit 95.000 kr in 2027; top-topskat gone from 2028, mellemskat from 2029, topskat 15%) is not in the plan | Pending | `tax/dk/rates-2027.ts`, Rules tab | 2026-12-21 | When the bills are voted (from early 2027) |
| D3 | Thresholds rise with the indexation input after 2027 (default the same as inflation) | Choice | `thresholdIndex` | 2026-12-05 | — |
| D4 | § 53 A: no deduction, return as capital income while fully liable, tax-free payouts | Law (excerpt) | `simulate.ts` (s53), `tax/dk` | 2026-12-06 | Yearly |
| D5 | Non-resident tax on Danish pensions: 25% in place of kommuneskat, no AM-bidrag or kirkeskat, bund/mellem/top as residents, full personfradrag | Law (excerpt) | `dkNonResidentPensionTax`, `nonResidentKommune` | 2026-12-06 | Each autumn (the 25% is reset from the national average) |
| D6 | Aldersopsparing and § 53 A payouts are outside limited tax liability | Law (excerpt) | `simulate.ts` (penFree) | 2026-12-06 | Yearly |
| D7 | PAL-skat exemption abroad applied for (form 07.058); option on by default | Law (excerpt); applying is your choice | `palExemptAbroad` | 2026-12-06 | Yearly |
| D8 | Folkepension: 9/10 rule from July 2025, share in whole percent; under a year nothing; the 3-year minimum and EU eligibility periods not checked | Law (excerpt) + Choice | `statePension.ts` `folkepensionShare` | 2026-12-06 | Each autumn |
| D9 | Folkepension age: 67/68/69/70 by year of birth (input) | Law (L 149 2024-25); later steps need new laws | input `statePensionAge` | 2026-12-06 | When a new age law is debated (every 5 years) |
| D10 | Folkepension amount is the user's input (grundbeløb 7.544 kr in 2026; pensionstillæg means-tested, not modelled) | Choice | input `statePension` | 2026-12-06 | Each autumn |
| D11 | Exit tax on shares ≥ 100.000 kr, deferred interest-free (henstand) by default | Law | `tax/dk/exitDeferral.ts` | 2026-12-05 | Yearly |
| D12 | ASK closed on moving abroad (value moves to the investment account) | Choice (the law lets you keep it; Spain would then tax it like any account) | `simulate.ts` move | 2026-12-06 | — |
| D12b | Filling the ASK from the investment account (option `fillAsk`): today and each 1 January while living in Denmark, up to the cap's room; the shares are sold (a gain on the part taxed when sold is taxed that year), the cash goes in at once. Withdrawals free room again under the deposits basis from 2028 | Choice (the law caps deposits; the timing is the plan's) | `simulate.ts` | 2026-12-06 | With D1 |
| D13 | Ejendomsværdiskat and grundskyld after the 2024 reform; grundskyld promille is an input | Law | `tax/dk/rates-2026.ts` | 2026-12-21 | Each autumn |
| D13b | Worked out from the price (80% of it, as if the public valuation matched the price) unless the sales prospectus amounts are entered (`evsYear`, `grundYear`); entered amounts then move with the home's value. Public valuations are often well below the price, so the worked-out taxes run high | Choice | `simulate.ts` setCosts | 2026-12-06 | — |
| D14 | Child benefit bands and income cut | Law | `childBenefit` in each year's rates file | 2026-12-21 | Each autumn |
| D15 | Kommuneskat default 23,39% (input) | Unverified | `defaults.ts` | 2026-12-05 | Each autumn |
| D16 | Rentefradrag: loan interest and bidrag are negative capital income, worth the kommune (and kirke) rate plus an 8% nedslag on the first 50.000 kr a year (not indexed); married couples pool their capital income and get the 8% on up to 100.000 kr (PSL § 11). A partner's own capital income is counted as yours | Law (excerpt) + Choice | `tax/dk/index.ts` (nedslag, `spouses`) | 2026-12-06 | Each autumn |
| D16b | The tax the interest saved (`interestRelief`) is the year's tax worked out again without the interest; it is split between homes by their interest and counted in a sold home's profit or loss | Choice | `simulate.ts`, `ui/homeResult.ts` | 2026-12-06 | — |
| D17 | Investment account: a share is taxed yearly on its gains (lagerbeskatning: ETFs, accumulating funds) and the rest when sold (realisation: shares), as share income with one loss carry-forward. Each part keeps its share of the account: deposits and sales are split by it, both earn the stock return | Law + Choice (the mix is yours) | input `depotLager`; `simulate.ts` (basisL, basisR) | 2026-12-06 | — |
| D18 | Tinglysningsafgift (registration tax) on a purchase: deed 1.850 kr + 0,6% of the price, mortgage 1.825 kr + 1,25% of the loan (1,45% until 2025). Reusing the seller's registered mortgage deeds (hovedstolsprincippet) is not modelled: the saving can be taken off `otherClosing` | Law | `tinglysSkoede`, `tinglysPant` in `rates-2026.ts` | 2026-12-13 | Each autumn |
| D19 | Example home price growth 3% a year: inflation (2,5%) plus half a point. Flat prices rose about 6½% a year from 1992 to 2020 (+479%, Danmarks Statistik), but mostly while interest rates fell from about 10% to about 1%, which cannot repeat; a small real gain is a cautious middle. An input: the result shows it next to the comparison with renting | Choice | `HOME_DEFAULTS.appreciation` | 2026-12-13 | — |
| D20 | Example selling costs 2% of the value. Selling a 3–4 M kr flat costs about 60.000–90.000 kr in all: the estate agent's fee (Bolius' example about 50.000 kr; 20.000–100.000 kr quoted, incl. moms), marketing 10.000–15.000 kr, energy label, ejerlejlighedsskema (association statement), ejerskifte fee 2.000–3.000 kr; 15.000–20.000 kr selling yourself. That is 1,5–3% of the price; the costs are partly fixed, so 2% overstates them for an expensive home and understates them for a cheap one | Unverified (rule of thumb) | `HOME_DEFAULTS.sellCostPct` | 2026-12-13 | When agents' fees are surveyed again (Bolius, Forbrugerrådet Tænk) |

## Spain

| ID | Assumption | Status | Code | Last checked | Recheck |
|---|---|---|---|---|---|
| S1 | State IRPF scale and savings scale (19–30%) | Law (excerpt) | `tax/es/rates-2026.ts` | 2026-12-06 | December–January |
| S2 | Madrid regional scale; its own mínimo (5.956,65 € +1.234,26 € at 65 +1.502,58 € at 75, 2025 figures) | Law (excerpt); a 0,5-point cut for 2027 is announced only | `regional.madrid`, `regionalMinimo` | 2026-12-06 | Spring 2027 |
| S3 | Catalonia regional scale (DL 5/2025), state mínimo | Law (excerpt) | `regional.catalonia` | 2026-12-06 | Spring (budget) |
| S4 | Mínimo by age, set against savings when the general base is smaller; each half subtracts its own | Law | `esMinimo`, `makeES` | 2026-12-06 | December–January |
| S5 | Ratepension, livrente, folkepension are work income in Spain (Nordic DGT rulings) | Ruling | `makeES` | 2026-12-06 | Any new DGT ruling |
| S6 | Social security 6,5% to 61.214,40 €; solidarity 0,19 / 0,21 / 0,24% above (the last two derived from the totals) | Law (excerpt) | `ssEmployee`, `ssSolidarity` | 2026-12-06 | January–March |
| S7 | Work-income reduction (art. 20); DA 61ª credit 2026 | Law (excerpt) | `red`, `smiCredit` | 2026-12-06 | December–January (the credit is set yearly) |
| S8 | Wealth tax: state scale, Catalonia's scale and 500.000 € mínimo, Madrid's 100% bonificación, main home 300.000 € | Law (excerpt) | `wealth` in `rates-2026.ts`, `esWealthTax` | 2026-12-06 | Spring (regional budgets) |
| S9 | Solidarity tax on large fortunes (ITSGF) in force with no end date | Law (excerpt), politically contested | `solidarity` | 2026-12-06 | Each June–July |
| S10 | Danish pensions count in the wealth tax (only Spanish plans are exempt; DGT has taxed foreign schemes; no ruling on Danish ones) | Ruling (by analogy); option `esPensionWealth` | `makeES` | 2026-12-06 | Any new DGT ruling |
| S11 | Aldersopsparing and § 53 A payouts taxed in full as work income (no ruling); option to tax only the growth | Choice (cautious reading) | `esFreePayout` | 2026-12-06 | Any new DGT ruling |
| S12 | Pension: base reguladora with the dual window to 2040, 50–100% scale, gaps, 14 payments, CPI revaluation; maximum pension 3.359,60 € (+0,115 pt a year) | Law (excerpt) | `statePension.ts`, `ES_2026.pension` | 2026-12-06 | December–January |
| S13 | Maximum base 5.101,20 € (+1,2 pt a year to 2050); minimum base 1.424,40 € | Law (excerpt); minimum base Unverified | `ES_2026.pension` | 2026-12-06 | January–March |
| S14 | EU pro rata: Danish months count; in the window they take the nearest Spanish base (Annex XI Spain; C-2/17) | Law (excerpt) | `esPensionMonthly` | 2026-12-06 | Yearly |
| S15 | Pension claimed at 67, or 65 with 38½ years (all EU years counted); no early or deferred retirement, no minimum-pension top-ups, no "2 of the last 15 years" check | Choice | `simulate.ts` (esClaim65/67) | 2026-12-06 | — |
| S16 | Valor catastral at 40% of market value (set at 50% by law, often lower where old): homes in the wealth tax at max(cost, 50% of value) [the wealth tax's own ratio]; IBI and the imputed income at 40% | Unverified ratio | `cadastralOfMarket`, `wealth.cadastralOfMarket` | 2026-12-06 | When a home's real valor catastral is known: enter it |
| S17 | IBI 0,5% of the valor catastral (≈ 0,2% of value); ITP Madrid 6%, Catalonia 10–13% marginal (DL 5/2025), other regions 8%; notary, registry, gestoría 1%; new-builds' IVA not modelled | Law (excerpt) for the rates; Unverified for IBI's rate and the fees | `ibi`, `itp`, `notaryEtc` | 2026-12-06 | Yearly (regional budgets) |
| S18 | A main home's gain: exempt from 65, or in the share of the proceeds a new main home you buy in the plan within 2 years before or after takes up (at its planned price); taxed if lived in under 3 years. A home owned today is taken as lived in 3 years or more | Law (excerpt) + Choice (the plan's next home as the reinvestment) | `taxableSaleGain`, `reinvested` in `simulate.ts` | 2026-12-06 | Yearly |
| S18b | Plusvalía municipal ≈ 1% of the price when there is a gain (real: land share of the valor catastral × a coefficient by years held, up to 30%) | Unverified (rule of thumb) | `plusvalia`, `saleTax` | 2026-12-06 | When the coefficients change (yearly) |
| S18c | Second homes not let: imputed income of 1,1% of the valor catastral in the general base (2% if not revised: not modelled); from 2027 1,1–3% by the total of such homes (RDL 29/2026); a non-resident pays IRNR 19% on 1,1% of it and 19% on a sale's gain, unless the country they live in taxes the gain | Law (excerpt) | `esImputed`, `propertyTax`, `saleTax` | 2026-12-06 | Spring 2027 (validation of RDL 29/2026) |
| S18d | Letting as a tenant's home: rent less running costs, IBI, interest (at most the rent) and 3% a year of the building's cost; a positive net reduced by 50% (the higher reductions for new contracts in stressed areas not modelled) | Law (excerpt) + Choice (50%) | `esLetIncome` | 2026-12-06 | Yearly |
| S19 | Gains counted from what you paid after moving (no step-up) | Law | `depotCost` in `simulate.ts` | 2026-12-06 | — |
| S20 | Spouses: a couple holds the household's wealth half each (married or not); each spouse's own allowance (700.000 €) and main home exemption (300.000 €) on their half; the partner's own pension counted as like yours | Choice (ownership); Law (individual wealth tax) | `simulate.ts` wealth block | 2026-12-06 | — |
| S21 | The 2026 rules are kept for later years. Spain's income and wealth tax thresholds rise only by `esIndex` (default 0%: Spain does not index them by law; the state brackets have not been raised for inflation since 2015, the wealth tax's 700.000 € since 2011), so inflation pushes income into higher brackets. Social security limits keep the general indexation, as the law raises them yearly | Law (no indexation) + Choice (the rate) | `esIndex`, `makeES` | 2026-12-06 | Each Ley de Presupuestos; set `esIndex` if Spain starts indexing |
| S22 | § 53 A pension paid out at once (choice `take53`: over the payout period, the day before moving abroad, or on a date): tax-free while living in Denmark (PBL § 53 A stk. 5); taken out before moving, Spain does not tax it (not yet resident); taken out while abroad, that country taxes it as a payout. Invested in the investment account at its value (its cost for Spain's gains tax). Whether a full early payout is allowed, and its fees, depend on the contract: not modelled. Spain has no pension product that takes a lump sum (plan de pensiones contributions capped at 1.500 € a year) | Law (excerpt) + Choice | `take53Out` in `simulate.ts` | 2026-12-06 | Yearly; check the contract before relying on it |
| S23 | Your pension while working abroad (choice `abroadPension`). Default: a job there with no pension plan (most common in Spain): the contributions you and your employer pay today are paid as salary instead (the same total pay). Or a company pension plan there: a separate pot (in Spain: returns untaxed, exempt from wealth tax, payouts work income; at most 10.000 € a year, own and employer together, art. 5.3 TRLPFP, the rest paid as salary), paid out over the same payout period, taxed where you live (Denmark: PAL-skat on its return while you live there), not taxed by Denmark at source. Or, still employed from home (remote or posted): today's scheme keeps the contributions (a § 53 A scheme is made for this); Spain's deduction for contributions to a foreign scheme is not checked | Choice | `abroadPension` in `simulate.ts` | 2026-12-06 | — |

## Between countries

| ID | Assumption | Status | Code | Last checked | Recheck |
|---|---|---|---|---|---|
| X1 | No Denmark–Spain tax treaty since 1 January 2009; the 2007/2008 grandfathering not modelled | Law (excerpt) | `simulate.ts` (dkSrc), Rules tab | 2026-12-06 | Any time (news of a new treaty) |
| X2 | Spain credits the Danish tax up to its own average rate on that income (art. 80) | Law | `makeES` (`foreignTax`) | 2026-12-06 | Yearly |
| X3 | Income taxed by the country you live in when earned; a year split by a move is taxed by each on its months | Choice (no split-year treaty rules) | `simulate.ts` buckets | 2026-12-05 | — |
| X4 | Investments and wealth taxed by the country you live in on 31 December | Choice | `simulate.ts` | 2026-12-06 | — |
| X5 | Exchange rates fixed (DKK per €, $, CHF inputs) | Choice | inputs | 2026-12-05 | — |
| X6 | Other countries (US, Switzerland, generic) are simpler models; their unverified figures are marked in `docs/RATES.md` | Unverified in part | `tax/us`, `tax/ch`, `tax/flat` | 2026-12-06 | Before relying on them |
| X7 | A tax on a home's sale charged by the home's country whoever sells (Swiss property gains tax, Spain's plusvalía and non-resident tax), on top of any income tax where you live on the gain; no credit between them modelled | Choice | `saleTax`, `simulate.ts` sale | 2026-12-06 | — |

## Switzerland (Zürich)

| ID | Assumption | Status | Code | Last checked | Recheck |
|---|---|---|---|---|---|
| C1 | Federal and Zürich 2026 income tariffs (indexed); some bounds from secondary tables, checked against ESTV form 58c at 82.000 CHF | Law (excerpt) | `federal`, `zurich` | 2026-12-06 | Yearly (cold-progression indexation) |
| C2 | Eigenmietwert abolished from 1 January 2029 (Federal Council 1.4.2026); until then 1,95% of market value (65% of a 3% rent) less the 20% flat deduction, on homes in Switzerland you use (main and second); interest deductible up to investment income (imputed rent and rents included) + 50.000 CHF | Law (excerpt) + Unverified ratio | `chImputedRent`, `eigenmietwert` | 2026-12-06 | 2028 (cantons' second-home tax), and if Zürich publishes a city rate |
| C3 | From 2029 interest deductible only in the share of Swiss let property in all assets: taken as the interest on let homes; the first-time buyer deduction (5.000 / 10.000 CHF falling over 10 years) not modelled | Law (excerpt) + Choice | `incomeTax` in `tax/ch` | 2026-12-06 | 2028 (final ordinance) |
| C4 | Property gains tax by the municipality where the home is, § 225 tariff 10–40%, +50% within a year, +25% within two, −5% after 5 years to −50% at 20; a home owned today taken as held 2 years or more (its purchase date is not asked); a main home's tax deferred in the share reinvested in a Swiss home you buy in the plan within 2 years (the holding period carrying over not modelled) | Law (excerpt) + Choice | `chGainsTax`, `saleTax` | 2026-12-06 | Yearly |
| C5 | Wealth tax: Zürich § 47 tariff (81.000 CHF free, 0,5–3‰) × Steuerfuss on net wealth; Swiss homes at 80% of market value (Weisung 2026: 70–100%); homes abroad and their loans, and pensions, left out; spouses each taxed on half | Law (excerpt) + Unverified ratio | `chWealthTax`, `homeTaxValue` | 2026-12-06 | Yearly; when the Federal Supreme Court rules on Weisung 2026 |
| C6 | Buying: no transfer tax; notary and registry 0,2% of the price, the mortgage note 0,2% of the loan, all paid by the buyer | Unverified (secondary sources) | `closingPrice`, `closingLoan` | 2026-12-06 | — |
| C7 | A Swiss resident's homes abroad: their gains and imputed rent not taxed in Switzerland (exempt; their effect on the rate ignored); their rent is still counted as Swiss income here (in reality exempt, counted only for the rate) | Choice | `tax/ch` | 2026-12-06 | — |

## Couples

| ID | Assumption | Status | Code | Last checked | Recheck |
|---|---|---|---|---|---|
| P1 | A partner joins on the day you move in together (`partnerFrom`): from then their salary, pension and state pension are the household's income, their own living and yearly costs are added, the rent becomes the rent together, and their savings join the cash. Before, the plan is yours alone; their pension grows apart and counts from that day | Choice | `simulate.ts` (`togetherDay`) | 2026-12-06 | — |
| P2 | Each of you has your own living costs; housing (rent, homes) and children's costs are the household's, entered once. Retired, the partner's costs fall to the same share as yours from their own retirement | Choice | `simulate.ts`, `schema.ts` | 2026-12-06 | — |
| P3 | What the household owns (cash, investments, homes and their loans, lettings) is held half each, married or not: its income (interest, loan interest, gains, rent, imputed rent) is split between you; pay and pensions stay each your own | Choice (gananciales-like) | `simulate.ts` (`sh`) | 2026-12-06 | — |
| P4 | A tax-advantaged account (ASK, Roth IRA, the other country's) for each of you: the cap is doubled for a couple (the US spousal IRA needs a marriage: not checked) | Law (DK, US) + Choice | `simulate.ts` (`room`) | 2026-12-06 | Yearly |
| P5 | Married from the year you live together; the country's rules for spouses apply for the whole year (status on 31 December) | Choice | `simulate.ts` (`married`) | 2026-12-06 | — |
| P6 | Denmark, married: an unused personfradrag passes to the spouse at its tax value (kommune + kirke rate; bundskat rate against the state taxes); the couple's net capital income is placed with the higher earner, with the 110.000 kr (mellemskat) and 100.000 kr (8% nedslag) limits shared. Underskud (negative taxable income) transfer not modelled | Law (secondary: Juridisk Vejledning C.F.1.6.5, C.A.8.2) | `DK.couple` | 2026-12-06 | Yearly |
| P7 | Spain, married: each year the lower of two individual returns and one joint return (one scale, one mínimo with each spouse's age increase, 3.400 € off the general base then the savings base, one work-income reduction, no low-pay credit) | Law (art. 84 LIRPF) + Choice (the details of the joint work reduction) | `makeES` (`calc`) | 2026-12-06 | Yearly (budget law) |
| P8 | Switzerland, married: one return on the married tariffs (federal and Zürich), less the two-earner deductions and the federal 2.800 CHF married deduction; wealth on the married tariff (161.000 CHF free). Separate taxation of spouses, law from 1 January 2032, not modelled | Law; several tariff bounds [UNVERIFIED, secondary tables] | `makeCH` (`calc`) | 2026-12-06 | Yearly; before 2032 |
| P9 | United States, married: filing jointly (joint brackets, standard deduction, gains bands, NIIT and additional Medicare from 250.000 $, Social Security from 32.000 $); a home sale's exclusion 250.000 $ per owner. The senior deduction (2025–2028) not modelled | Law (Rev. Proc. 2025-32); gains bands [UNVERIFIED] | `makeUS` (`calc`) | 2026-12-06 | Each autumn |
| P10 | Unmarried partners are two singles everywhere (Spain: no joint return for parejas de hecho; Switzerland: Grundtarif each; US: single each) | Law | — | 2026-12-06 | — |
| P11 | State pensions are entered: a couple's folkepension pensionstillæg (4.467 kr each, tested on the couple's income), Switzerland's 150% cap for a married couple's AHV and Spain's higher minimum with a dependent spouse are noted in the form, not computed | Choice | `schema.ts` (help) | 2026-12-06 | Yearly |
| P12 | The partner's breaks and job changes work as yours: a break has no salary and no pension contributions, their costs go on; a job change sets a new salary path, raise and pension rates; all stop at their retirement age. They have no moves: the household lives where you do, and a job's country is ignored | Choice | `career.ts` (`partnerWork`), `simulate.ts` | 2026-12-06 | — |

## Markets and modelling

| ID | Assumption | Status | Code |
|---|---|---|---|
| M1 | Returns, volatility, inflation, home price growth and their correlations are inputs (lognormal monthly draws in Monte Carlo) | Choice | `montecarlo.ts`, `defaults.ts` |
| M2 | Monthly steps split on events, flows prorated by days, taxes settled each 31 December | Choice | `simulate.ts` |
| M2b | Pessimistic and optimistic outlooks (ready-made scenarios): every guess about the years ahead moved at once, in points a year from the baseline. Pessimistic: stocks −2, pensions −1,5, cash −1, inflation +1, raises −1 (partner's too), home prices −2, variable mortgage rates at reset +1. Optimistic: stocks +1, pensions +1, cash +0,5, inflation −0,5, raises +0,5, home prices +1, variable rates at reset −1. Downside moves are larger than upside ones; each stays within its input's bounds. All going wrong together is unlikely: a wide range, not a forecast. Monte Carlo already draws returns and home prices around each plan's own | Choice | `OUTLOOK_OFFSETS`, `outlookStarter` in `ui/scenarios.ts` |
| M3 | Spare cash above 1,5 × the buffer is invested, also in retirement (option `sweep`) | Choice | `simulate.ts` |
| M3b | Retired, the cash buffer is kept: investments are sold each month to refill it (investment account first, then ASK). While working, pay refills it | Choice | `simulate.ts` |
| M4 | Interest rates fixed except variable mortgages' resets | Choice | `simulate.ts` |
| M5 | Things you own (a car, furniture, a watch, art) count in net worth at a value of the person's own: today's value they enter (or Kontoro's), then their chosen rule from today: keeps its value (nominal: so it loses to inflation in today's money), loses a share a year down to a floor, falls evenly to an end value by a date, or gains a share a year. Never sold, spent or taxed (no wealth tax on them, no gain), no Monte Carlo shocks, never part of liquid money or the FI test. The same in every scenario, like the balances. A straight line runs from today's value (not the purchase price) to the end value; the rules are Kontoro's (2026-12-20) | Choice | `engine/things.ts`, `simulate.ts`, `ui/things.ts` |
