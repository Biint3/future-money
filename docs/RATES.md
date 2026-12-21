# Danish rates used (income years 2026 and 2027)

2026 checked 2026-12-05, 2027 checked 2026-12-21. Each year uses its own file (`rates-2026.ts`, `rates-2027.ts`; `rates.ts` picks it); years after the newest file are indexed from it by the user's "threshold indexation" input.

## 2027 amounts (`rates-2027.ts`): the law as it stands

Regulated by 2,9% (PSL § 20). Read through search results on 2026-12-21: the pages could not be opened from this environment. One secondary page gave 54.100 kr as the 2027 personfradrag; the ministry's table says 55.700.

| Constant | 2027 | Source |
|---|---|---|
| Personfradrag | 55,700 kr | Tax ministry, "Beløbsgrænser i skattelovgivningen, der reguleres efter personskattelovens § 20, 2026-2027" (svmn.dk, under Tal og metode, Satser) |
| Mellemskat / topskat / top-topskat limit (after AM) | 659,900 / 800,500 / 2,668,200 kr | same |
| Capital income base for mellemskat | 56,600 kr (113,200 for a couple) | same |
| Aktieindkomst at 27% | up to 89,600 kr | same; more than the 2,9%, as an earlier law raises the limit in steps |
| Ratepension cap | 70,700 kr | same |
| Jobfradrag | above 242,100 kr, max 3,200 kr | same |
| Beskæftigelsesfradrag | 12.75%, max 65,200 kr | secondary: statsbudget.dk, akassetips.dk |
| Aldersopsparing | 10,200 kr; 66,000 kr in the last 7 years | secondary: velliv.dk, "Nye skattegrænser" |
| Child benefit | 5,478 kr a quarter at 0–2, 4,332 at 3–6, 3,408 at 7–14; 1,136 kr a month at 15–17; cut by 2% of income above 989,100 kr | VEJ nr. 10334 of 25/11/2026, via valutaomregner.dk and myntr.dk |
| ASK cap under the law as it stands | 179,300 kr | secondary: aktietip.dk. The plan uses the agreed 257,300 kr instead (table below) |
| Ejendomsværdiskat limit | 9,007,000 kr (2026 and 2027) | vurderingsportalen.dk, "Ejendomsværdiskat" |

**Pending, not used:** the tax reform agreed on 12 November 2026 (svmn.dk, "Aftaletekst skattereform" and "Faktaark: ændringer i satser og beløbsgrænser"). Mellemskat limit 673,900 kr in 2027 and 780,900 kr in 2028, abolished from 2029; top-topskat abolished from 2028; topskat 15% from 2029; share income limit 95,000 kr in 2027. Change `rates-2027.ts` when the bills pass.

## 2026 amounts and the rules for every year

| Constant | Value | Source |
|---|---|---|
| Bundskat | 12.01% | skat.dk, "Bundskat, mellemskat, topskat og toptopskat" |
| Mellemskat / topskat / top-topskat | 7.5% / 7.5% / 5% | skat.dk (same page) |
| Personfradrag | 54,100 kr | themis.dk, "Oversigt over beløbsgrænser 2026" |
| Mellemskat threshold (after AM) | 641,200 kr | themis.dk; Ældre Sagen |
| Topskat threshold | 777,900 kr | themis.dk |
| Top-topskat threshold | 2,592,700 kr | Nordea; themis.dk |
| Capital income base for mellemskat | 55,000 kr | skat.dk |
| Skatteloft (bund + mellem level) | 44.57% | themis.dk |
| AM-bidrag | 8% | themis.dk |
| Beskæftigelsesfradrag | 12.75%, max 63,300 kr | BDO; dinero.dk |
| Jobfradrag | 4.5% above 235,200 kr, max 3,100 kr | dinero.dk; Ældre Sagen |
| Negative capital income | municipal rate + 8% on the first 50,000 kr (≈33% / 25%); married couples pool their net capital income, 8% on up to 100,000 kr | themis.dk; dinero.dk; personskatteloven § 11 |
| Aktieindkomst | 27% up to 79,400 kr, 42% above | themis.dk; financer.dk |
| Aktiesparekonto | 17% on yearly gains; cap 174,200 kr (2026) | skat.dk, "Aktiesparekonto" |
| ASK cap 2027–2029 | 257,300 / 334,300 / 514,600 kr (2027 level); from 2028 measured on deposits | Dansk Erhverv and Nordnet, Nov 2026 agreement, **pending legislation** |
| PAL-skat | 15.3% | skat.dk, "Skat af pensionsafkast" |
| Ratepension cap | 68,700 kr a year (deductible); contributions above it go to a livrente | skat.dk/pensionsfradrag, "Fradrag for indbetalinger til pension" (2026) |
| Aldersopsparing cap | 9,900 kr a year (64,200 kr within 7 years of state pension age); no deduction, AM-bidrag withheld, tax-free payout | skat.dk, "Aldersopsparing" (2026) |
| Pension under PBL § 53 A (no deduction) | Contributions taxed as salary (AM-bidrag withheld); yearly return taxed as capital income while fully tax liable to Denmark, computed by the PAL method with losses carried forward (no PAL-skat); payouts tax-free if no deduction was given in Denmark or abroad (documentation required since 2010); employer's consent needed to change a scheme | tax.dk / Juridisk vejledning C.A.10.4.2.3.5 (return as capital income); info.skat.dk SKM on PBL § 53 A, stk. 5 (payouts); SKM2022.30 styresignal (PAL-method return computed by the holder); PFA, "Du skal udstationeres" and its § 53 A guide (no deduction, tax-free payout, employer's signature). Checked 2026-12-06 through search results; the pages could not be fetched from this environment |
| Børne- og ungeydelse (child benefit) | 5,370 kr a quarter at 0–2, 4,248 at 3–6, 3,342 at 7–14; 1,114 kr a month at 15–17; tax-free; cut by 2% of income above 961,100 kr (borger.dk; another borger.dk page says 961,000 kr). The app approximates the income as gross salary + employer pension + pension payouts + state pension, and cuts the total for all children. Indexed like the tax thresholds. | borger.dk, "Børne- og ungeydelse" and "Når din børne- og ungeydelse er nedsat" (2026) |
| Spouses: aktieindkomst threshold | 2 × 79,400 kr = 158,800 kr for a married couple (shared); each spouse has their own ASK and cap | skat.dk, "Aktieindkomst" (2026) |
| Spouses: personfradrag | An unused personfradrag passes to the spouse at its tax value: kommune + kirke rate against their kommune- and kirkeskat, the bundskat rate (12,01%) against their state taxes (PSL § 10, stk. 3–4); married and living together at year end | Juridisk Vejledning C.F.1.6.5 (tax.dk); skat.dk, "Ægteskab, skilsmisse og skat" |
| Spouses: capital income | Net capital income taken together; positive capital income above 2 × 55.000 kr in the mellemskat base of the higher earner | Juridisk Vejledning C.A.8.2; skat.dk |
| Folkepension, couples | Grundbeløb 7.544 kr a month (same); pensionstillæg 8.729 kr single, 4.467 kr each for a couple (married or cohabiting) [secondary: Ældresagen, bm.dk satser 2026] | borger.dk; aeldresagen.dk |
| Tax-free Danish payouts while living abroad | Aldersopsparing and § 53 A payouts are tax-free in Denmark and outside its limited tax liability. Living abroad, the country of residence taxes them (Spain: in full as work income by default; the option `esFreePayout` = 'gain' taxes only their growth as savings income, as Spain has no ruling on them). Denmark ended its treaty with Spain from 1 January 2009 (people resident in Spain on 28 November 2007 whose pension started by 31 January 2008 are still covered: not modelled); no new one is in force | skat.dk, "Danish pensions if you move abroad" (section "No double taxation agreement with Spain"); lov 85/2008 § 3; DGT V3174-20, V0322-25 ("en su integridad"). Checked 2026-12-06 through search results; the pages could not be fetched from this environment |
| Danish tax on Danish pensions paid abroad (begrænset skattepligt) | Ratepension, livrente and folkepension paid to someone living abroad: 25% in place of kommuneskat (national average, rounded down, since 2023), no kirkeskat, no AM-bidrag, bundskat and mellem/top-skat as residents, the full personfradrag (54.100 kr) for a full year abroad. Modelled for Spain, where no treaty limits it; Spain credits it (row below). `nonResidentKommune` in `rates-2026.ts` | KSL § 2 stk. 1 nr. 9 and nr. 11; PSL § 8 c; skat.dk, "Pension from Denmark when you live abroad" (search results, 2026-12-06) |
| PAL-skat after moving abroad | Non-residents can apply to have the pension return exempted from PAL-skat (form 07.058); it is not automatic. Option `palExemptAbroad`, on by default. (Not for people living in Sweden from 2025 or in Greenland.) | PAL § 2 stk. 2 and bek. 1311/2012; skat.dk form 07.058 (search results, 2026-12-06) |
| Folkepension by years of residence | Reaching pension age on or after 1 July 2025: in full with residence in Denmark for 9/10 of the months from 15 to pension age; otherwise that fraction (months ÷ (0,9 × months)), in whole percent. Under a year: nothing (the plan does not check the 3-year rule for people living in Denmark, nor EU periods for eligibility). Paid abroad in the EU on application. Input `yearsAbroad` (years outside Denmark since 15, until today) plus the plan's months abroad | Pensionsloven § 5 as amended by lov 442/2018; borger.dk "Folkepension, hvis du har boet i udlandet" (search results, 2026-12-06) |
| Folkepension amounts 2026 | Grundbeløb 7.544 kr a month (90.528 kr a year), no longer income-tested; pensionstillæg (single) 8.729 kr a month, reduced by 30,9% of other income above 99.200 kr (not modelled: enter the amount you expect) | borger.dk, "Satser for folkepension 2026"; L 117 2022-23 (search results) |
| Folkepension age | Born up to 1962: 67; 1963–66: 68; 1967–70: 69; from 1971: 70 (input `statePensionAge`) | L 149 2024-25 (folkepensionsalder 70 from 2040) |
| Exit tax on shares (fraflytningsbeskatning) | Moving abroad with shares worth 100,000 kr or more: unrealised gains are taxed as share income as if sold that day. The limit applies per spouse (the app counts the household account). | skat.dk, "Skat af aktier, hvis du flytter fra Danmark"; ABL § 38 (2026) |
| Deferral of the exit tax (henstand) | On by default (`exitDefer`): the tax becomes a balance (henstandssaldo), interest-free, applied for with form 04.065 and a holdings list by 1 July of the year after the move and filed every year after; security only when moving outside the EU and the Nordic countries (not a cost in the app). Selling the shares you left with repays the tax on their gain at the move, less the tax value of a fall in price since (later gains are not taxed by Denmark); once all are sold, the rest lapses. The app sells its single investment account pro rata (so each sale repays that share of the balance, an approximation of the two-rate share tax); dividends, which also trigger repayments (less tax paid on them), are not separate from returns, so not modelled; moving back does not end the balance. The balance is shown in the move's event, not counted in net worth. | ABL §§ 39, 39 A; Juridisk vejledning C.B.2.14.2.8 (henstand, henstandssaldo, afdrag); skat.dk form 04.065 (May 2026) |
| Ejendomsværdiskat | 5.1‰ up to 9,007,000 kr, 14‰ above, on 80% of valuation (corrected 2026-12-21: the app had 10,018,000) | vurderingsportalen.dk, "Ejendomsværdiskat" |
| Grundskyld | municipal promille of land value × 80% (user input) | skat.dk |
| Tinglysning | deed 1,850 kr + 0.6%; mortgage (pant) 1,825 kr + 1.25% from 1 January 2026 (1.45% before) | skat.dk, "Tinglysningsafgift: ny afgiftssats pr. 1. januar 2026" (https://skat.dk/erhverv/afgifter-paa-varer-og-ydelser-punktafgifter/nyhedsbrev-afgifter/tinglysningsafgift-ny-afgiftssats-pr-1-januar-2026); skm.dk, FFL26 faktaark om tinglysning |

Home examples (inputs, not law): selling costs 2% of the value, from Bolius, "Så meget koster det at sælge en ejerlejlighed" (https://www.bolius.dk/saa-meget-koster-det-at-saelge-en-ejerlejlighed-8705) and Forbrugerrådet Tænk (https://taenk.dk/privatoekonomi/boligkoeb/ejendomsmaeglernes-priser-er-svaere-gennemskue); home price growth 3% a year, against +479% for flats from 1992 to 2020 in Danmarks Statistik (https://www.dst.dk/nyt/31471). See ASSUMPTIONS.md D19–D20.

Assumptions that are user inputs, not law: kommuneskat default 23.39% (Copenhagen, verify), state pension 7,000 kr/month from 70 (below the 2026 grundbeløb of 7.544 kr, as a cautious example), return and inflation assumptions.

Monte Carlo assumptions (also user inputs, not law): monthly stock and pension returns are lognormal with the median equal to the expected-return input and yearly volatility 16% (stocks) and 11% (pension). The two share one market shock: pension shock = ρ·stock shock + √(1−ρ²)·own noise, with ρ = 0.8 by default, a judgement for a typical Danish markedsrente pension holding mostly equities. Home prices get one national monthly shock, the same for every home you own: lognormal with the median equal to each home's appreciation input, yearly volatility 8% by default and correlation 0.3 with stocks (home shock = ρh·stock shock + √(1−ρh²)·own noise). The 8% is a judgement from the year-to-year swings in Danmarks Statistik's house price index (EJ55) outside the 2008–09 crash; regional and single-home risk is larger and not modelled. Interest rates stay fixed. No new tax constants.

Timing assumptions (model conventions, not law): the plan starts on today's date and runs to 31 December of the year you reach the last age. It steps by calendar month and splits a month on the day of any event (purchase, sale, the birthday that starts retirement, pension payouts or folkepension). Every flow, return and interest charge is prorated by days within the month, and each calendar month counts as one twelfth of a year, like the 30/360 convention Danish realkredit loans use. Loan repayments follow the monthly annuity, prorated in a part month. Prices, rents and salary move each 1 January by the growth since the start date. Taxes are settled each 31 December. The short first year (today to 31 December) is taxed as if its income had run all year, cut to the months covered, because the rest of the year's income came before the plan; a sale gain that year is added in full. Ejendomsværdiskat and grundskyld are charged for the days a home is owned, on its value on 1 January or at purchase.

## Homes other than the one you live in (checked 2026-12-05)

| Rule | Used in the model | Source |
|---|---|---|
| Sale of own home | Gain tax-free (parcelhusreglen) | skat.dk, "Salg af ejerbolig" |
| Sale of a summer house | Gain tax-free if you have used it yourself and the plot is under 1,400 m² (sommerhusreglen) | skat.dk, "Salg af sommerhus/feriebolig"; Juridisk Vejledning C.H.2.1.15.2 |
| Letting a home you don't live in | Rent minus costs is personal income, with AM-bidrag, as if it were salary; a deficit is deductible. Interest stays negative capital income | skat.dk, "Du udlejer en bolig, som du ikke selv bor i" |
| Ejendomsværdiskat on a let home | None while let under regnskabsmetoden (the accounting method); a home let all year is modelled with none | tax.dk, Juridisk Vejledning C.H.4.2.5.3 |
| Ejendomsværdiskat on a summer house | Same rates as a home (assumption, verify) | — |
| Sale gain on a let home | Capital income (PSL § 4, stk. 1, nr. 14); gain = sale price − selling costs − (price + buying costs) | tax.dk, Juridisk Vejledning C.H.2.1.9.1 |
| Realkredit lending limit | 80% of value for homes, 60% for summer houses (form warning only; verify) | realkreditlovgivningen (verify) |

Not modelled: the 10,000 kr per year allowance and improvements in the taxable gain, the bundfradragsmetode for short-term letting, ejendomsværdiskat for part-year letting.

### Work periods (assumptions, not tax constants)
- Raises land on 1 January, as for today's job. A job change on "projected salary" takes the salary in force that year on the previous path (as if you had kept working), then applies its own raise from the next 1 January.
- During a break nothing is paid into pension and monthly investing pauses; tax is withheld on the lower income and trued up at year end like any other year. No unemployment benefit (dagpenge), parental benefit (barselsdagpenge) or SU is modelled: enter a job change with a lower salary if you expect one.

### Mortgage rates (assumptions, not tax constants)
- Fixed rate: one rate for the life of the loan. Variable (F1/F3/F5 style): the rate in force until the first reset, then each reset (every 1, 3 or 5 years from the purchase day) moves to the "later rate" you enter. Payments are recomputed at each reset over the months left (annuity), so the loan still ends on its last month.
- Monte Carlo: each reset draws the new rate around the later rate with the standard deviation you enter ("mortgage rate uncertainty"), floored at 0%. Draws use their own random stream, so adding a variable loan does not change the stock and home draws.
- Refinancing (omlægning) on a date: the remaining balance moves to a new fixed rate; the cost you enter is paid in cash that day and counted as housing cost. No kursgevinst (buying the old bond back below par) is modelled: enter it as a lower cost if you expect one. Bidragssats is folded into the rate.

### Moving country (assumptions)
- Income (salary, pension payouts, state pension, rent) is taxed by the country you live in when it is earned. A year split by a move is taxed by each country on its months, each part as if it ran all year and then cut to its months (the same method as a short first year). Double-tax treaties and split-year reliefs are not modelled beyond this.
- Investments (the tax-advantaged account, the investment account, pension returns) are taxed by the country you live in at the end of the year. A country that taxes the investment account only when you sell taxes it that way whatever the setting for Denmark.
- A tax-advantaged account is a national product. When you move away it is closed: its gain that year is taxed by the country you leave, and its value moves into the investment account. (Denmark: an ASK requires full Danish tax liability.) Leaving Denmark with shares worth 100.000 kr or more, the exit tax applies (see the table above), paid at once or deferred.
- Homes keep the rules of the country they are in for property taxes and buying costs. A sale gain is taxed by the country you live in on the day of the sale, by its rules.
- Generic country: plain inputs (income tax incl. social contributions, tax on gains when sold, property tax %, buying costs %). No source: they are the user's assumptions.

## Spain (income year 2026, `tax/es/rates-2026.ts`; researched 2026-12-05)
Resident, territorio común; a married couple may file jointly. Unconfirmed figures are marked [UNVERIFIED] here and in the code.

| Item | Value | Source |
|---|---|---|
| Joint return (tributación conjunta) | Married couples, chosen each year: one scale, one mínimo personal (5.550 €, each spouse's age increase added), 3.400 € off the general base, the rest off the savings base (art. 84.2.3º LIRPF); no doubled brackets | AEAT, Manual Renta 2025, "Reducción por tributación conjunta"; BOE, Ley 35/2006 |
| Income of common assets | Half each under gananciales (art. 11 LIRPF; Código Civil); Catalonia: by ownership (separación de bienes). The plan takes half each | AEAT, Manual Renta 2024, ganancias: individualización |

| Item | Value | Source |
|---|---|---|
| State IRPF scale | 9,5 / 12 / 15 / 18,5 / 22,5 / 24,5% at 12.450 / 20.200 / 35.200 / 60.000 / 300.000 € | guiafiscal.es/irpf/tramos-irpf-2026/; taxdown.es/blog/irpf/tablas-irpf |
| Madrid regional scale | 8,5 / 10,7 / 12,8 / 17,4 / 20,5% at 13.362,22 / 19.004,63 / 35.425,68 / 57.320,40 € (0,5-point cut only from 2027) | taxdown.es/irpf/tramos-tablas-irpf-madrid; BOCM consolidated Decreto Legislativo 1/2010 (middle thresholds partly seen) |
| Catalonia regional scale | 9,5% to 12.500 €, 12,5% to 22.000, 16% to 33.000, 19% to 53.000, 21,5% to 90.000, 23,5% to 120.000, 24,5% to 175.000, 25,5% above (from 2025); totals check 22.940 € at 120.000 and 36.415 € at 175.000 | DL 5/2025 (Generalitat); taxdown.es/irpf/tramos-tablas-cataluna; naciodigital.cat |
| Other regions | escala supletoria: regional = state scale | guiafiscal.es (state scale × 2) |
| Savings scale | 19 / 21 / 23 / 27 / 30% at 6.000 / 50.000 / 200.000 / 300.000 € (30% from 2025) | guiafiscal.es; Ley 7/2024 (sede.agenciatributaria.gob.es) |
| Mínimo personal | 5.550 €, +1.150 € from 65, +1.400 € more from 75 (age on 31 December). Each half of the tax subtracts its scale on the mínimo (tax = scale(base) − scale(mínimo)); a mínimo larger than the general base is set against the savings base (art. 56.2) | arts. 56, 57, 63.1.2º, 74 LIRPF; sede.agenciatributaria.gob.es, manual IRPF, mínimo personal y familiar |
| Madrid's own mínimo (regional half) | 5.956,65 €, +1.234,26 € from 65, +1.502,58 € from 75. Catalonia uses the state's | AEAT manual IRPF 2025, Comunidad de Madrid page (DLeg 1/2010 art. 2) |
| Savings income on one scale | Interest, gains (and, as an option, the growth part of a Danish tax-free payout) are added on one savings scale before the scale is applied | art. 46, 49, 66, 76 LIRPF |
| Low-pay credit (DA 61ª, 2026) | 590,89 € up to 17.094 € gross work income, less 20% of the excess; employees only; other income ≤ 6.500 €; at most the tax on work income | RDL 5/2026 (search results) |
| Foreign tax credit (art. 80) | Danish tax on income Spain also taxes is credited up to Spain's average rate on the general base × that income | art. 80 LIRPF; TEAC 20.10.2025 |
| Danish pensions in Spain | Ratepension, livrente, folkepension: work income on the general scale (Nordic rulings DGT V0255-15, V1220-14, V0922-18) | DGT rulings, search results 2026-12-06 |
| Gains on the investment account after moving | Counted from what you paid (no step-up on arrival; Denmark's lager tax and exit tax step up only Danish values) | art. 35.1 LIRPF |
| Otros gastos deducibles | 2.000 € (art. 19.2.f LIRPF) | sede.agenciatributaria.gob.es, manual IRPF 2023, art. 19.2.f |
| Work-income reduction (art. 20) | 7.302 € to 14.852 €; −1,75 per € to 17.673,52; 2.364,34 − 1,14 per € to 19.747,50; only if other income ≤ 6.500 € [UNVERIFIED for 2026] | sede.agenciatributaria.gob.es, manual IRPF 2024, fase 3; supercontable.com |
| Employee social security | 6,5% (4,7 + 1,55 + 0,1 + 0,15) up to 61.214,40 € a year; cotización de solidaridad above it: 0,19% up to 10% above the maximum base, 0,21% to 50%, 0,24% beyond (employee share, 2026) | Orden PJC/297/2026 (boe.es); wolterskluwer.com bases 2026; bbvamijubilacion.es |
| Pension plan deduction | 1.500 € own; 10.000 € with an employer plan; ≤ 30% of net work income | vidacaixa.es; coverflex.com; ocu.org |
| Valor catastral | 40% of market value assumed (the law sets 50%, RM 0,5; older valuations are lower) [UNVERIFIED ratio] | Orden EHA/1213/2005; catastro.hacienda.gob.es |
| IBI (property tax) | 0,5% of the valor catastral (law 0,4–1,1%; Madrid 0,414%, Barcelona 0,66% in 2026), ≈ 0,2% of value [UNVERIFIED rate] | TRLRHL art. 72 (hacienda.gob.es); city ordinances (search results, 2026-12-06) |
| ITP (transfer tax, resale) | Madrid 6%; Catalonia 10% to 600.000 €, 11% to 900.000, 12% to 1,5 M, 13% above (marginal, DL 5/2025, since 27.06.2025); other regions 8% (Andalucía 7, Baleares 8, Valencia 9). New-builds pay IVA 10% + AJD instead: not modelled | DLeg 1/2010 Madrid art. 30; DL 5/2025 Catalonia; guiafiscal.es/patrimonio/itp (search results, 2026-12-06) |
| Notary, registry, gestoría | ≈ 1% (the lender pays the mortgage deed's costs since Ley 5/2019) [rule of thumb, UNVERIFIED] | Ley 5/2019 art. 14; notariado.org fee guides |
| Main-home gain | exempt from 65 (lived in 3 years), or in the share of the proceeds reinvested in a new main home within 2 years before or after; otherwise savings income | arts. 33.4.b, 38.1 LIRPF; art. 41 RIRPF; DGT practice (search results, 2026-12-06) |
| Plusvalía municipal (IIVTNU) | Seller, when the land gained: ≈ 1% of the price assumed (land share of the valor catastral × a coefficient by years, up to 30%) [rule of thumb] | TRLRHL arts. 104–110 (RDL 26/2021) |
| Second homes not let | Imputed income 1,1% of the valor catastral (revised values), general base; from 2027 1,1% to 100.000 €, 1,5% to 500.000, 2% to 1 M, 3% above, on all such homes together | art. 85 LIRPF; RDL 29/2026 (search results, 2026-12-06) |
| Letting a home | Rent less expenses (interest and repairs at most the rent) and 3% a year of the building's cost; a positive net reduced 50% (60–90% for some new contracts: not modelled) | arts. 22–23 LIRPF; Ley 12/2023 |
| Non-residents (IRNR) | 19% (EU/EEA) on a second home's imputed income (1,1%) and on a sale's gain (the buyer withholds 3%) | TRLIRNR arts. 24, 25; art. 25.2 |
| Wealth tax (Impuesto sobre el Patrimonio), state scale | 0,2% to 167.129,45 €, then 0,3 / 0,5 / 0,9 / 1,3 / 1,7 / 2,1 / 3,5% at 334.252,88 / 668.499,75 / 1.336.999,51 / 2.673.999,01 / 5.347.998,03 / 10.695.996,06 €; mínimo exento 700.000 € | Ley 19/1991 arts. 28, 30 (search results) |
| Wealth tax, Catalonia | Mínim 500.000 €; 0,21 / 0,315 / 0,525 / 0,945 / 1,365 / 1,785 / 2,205 / 2,75% on the same bands, 3,48% above 20 M€ while the ITSGF lasts | Codi tributari de Catalunya llibre sisè; DL 10/2024 (search results) |
| Wealth tax, Madrid | 100% bonificación: nothing, except the solidarity tax below | DLeg 1/2010 art. 20; Ley 12/2023 |
| Solidarity tax on large fortunes (ITSGF) | Mínimo 700.000 €; 0% to 3 M€, 1,7% to 5.347.998,03, 2,1% to 10.695.996,06, 3,5% above; the wealth tax paid is deducted. In force for 2025 and 2026 with no end date (it was "temporary") | Ley 38/2022 art. 3; RDL 8/2023 |
| Límite conjunto | Income tax + wealth tax at most 60% of the income tax bases (gains on assets held over a year and their tax left out); the wealth tax cut at most 80%; the same limit for the ITSGF | Ley 19/1991 art. 31; Ley 38/2022 art. 3.Doce |
| What counts | Worldwide net wealth on 31 December: cash, investments, homes at the highest of valor catastral (taken as 50% of market value [UNVERIFIED ratio]) and cost; main home exempt to 300.000 €, its loan deductible only for the taxed part; spouses each own half. Danish pensions count (option `esPensionWealth`, on): only Spanish plans are exempt, and DGT has taxed foreign schemes (V1049-19, V0875-22, V0878-22) | Ley 19/1991 arts. 4.Cinco, 4.Nueve.c, 9, 10, 17 |
| Spain's contributory pension (pensión de jubilación) | Age 67, or 65 with 38 years and 6 months. At least 15 years in all (EU years count), of which a year in Spain (EU rule). Base reguladora: the best 300 + 2k of the last 300 + 4k months over (300 + 2k) × 14/12 (k = year − 2025, at most 12), or to 2040 the last 300 over 350 if higher; bases older than 24 months uprated by prices; gaps 48 months at the minimum base, then half. Percentage 50% at 15 years, +0,19% a month for 248 months, then +0,18%: 100% at 37 years. Months in Denmark in the window take the nearest Spanish base. Theoretical amount on all years, capped, paid pro rata to Spanish years, or the Spanish-only pension if higher. 14 payments a year, uprated with prices | LGSS arts. 205, 209, 210, DT 40ª (RDL 2/2023); Reg. (EC) 883/2004 arts. 52, 57 and Annex XI Spain point 2; CJEU C-2/17 Crespo Rey |
| Pension limits 2026 | Maximum pension 3.359,60 € a month (prices + 0,115 points a year to 2050); maximum base 5.101,20 € (prices + 1,2 points a year to 2050); minimum base 1.424,40 € [UNVERIFIED] | RDL 2/2023; Orden PJC/297/2026 (search results) |

Indexation: Spain's income and wealth tax thresholds stay at their 2026 euro amounts unless you set a yearly rise (`esIndex`, default 0%); Spain does not index them by law. Social security limits rise with the general indexation.

Not modelled: complementos a mínimos (minimum pension top-ups), early or deferred retirement of Spain's pension, the 2-in-the-last-15-years rule, the wealth tax's exemption of business assets, valuation of deposits at the Q4 average, the exact plusvalía coefficients, the savings/general offset of losses. Spain does not index its brackets automatically; the indexation under Tax applies to every country.

## United States (tax year 2026, `tax/us/rates-2026.ts`; researched 2026-12-05)
Single filer, or married filing jointly for a married couple; federal rules plus a flat state income tax you enter.

| Item | Value | Source |
|---|---|---|
| Ordinary brackets | 10 / 12 / 22 / 24 / 32 / 35 / 37% at 12.400 / 50.400 / 105.700 / 201.775 / 256.225 / 640.600 $ | irs.gov newsroom, 2026 inflation adjustments (Rev. Proc. 2025-32); taxfoundation.org 2026 brackets |
| Standard deduction | 16.100 $ | Rev. Proc. 2025-32 |
| Long-term gains | 0% to 49.450 $, 15% to 545.500 $, 20% above (stacked on ordinary income) | Rev. Proc. 2025-32 §4.03; kiplinger.com |
| NIIT | 3,8% above 200.000 $ (not indexed) | irs.gov/taxtopics/tc559 |
| FICA | 6,2% to 184.500 $; Medicare 1,45%; +0,9% above 200.000 $ (not indexed) | ssa.gov 2026 COLA fact sheet; irs.gov/taxtopics/tc560 |
| Taxable Social Security | 50% above 25.000 $, 85% above 34.000 $ of provisional income [formula UNVERIFIED] | aarp.org; IRS Pub. 915 |
| Roth IRA | 7.500 $ a year | irs.gov newsroom, 401(k) limit 24.500 $ / IRA 7.500 $ for 2026 |
| §121 home sale exclusion | 250.000 $ per owner, 500.000 $ for a couple (not indexed) | irs.gov/taxtopics/tc701; Pub. 523 |
| Married filing jointly | Brackets 10 / 12 / 22 / 24 / 32 / 35 / 37% at 24.800 / 100.800 / 211.400 / 403.550 / 512.450 / 768.700 $; standard deduction 32.200 $; long-term gains 0% to 98.900 $, 15% to 613.700 $ [gains UNVERIFIED, secondary]; NIIT and additional Medicare from 250.000 $; Social Security taxable from 32.000 / 44.000 $ (cap 6.000 $) | irs.gov newsroom, 2026 inflation adjustments (Rev. Proc. 2025-32); kiplinger.com |
| Buying costs | 3% incl. lender fees [rule of thumb] | bankrate.com; americanbanker.com |
| Property tax | your rate; default 1% (national average ≈ 0,9%) | taxfoundation.org; eyeonhousing.org |

Assumptions: own pension contributions are a traditional 401(k) (no income tax, FICA due); the 24.500 $ limit is not enforced. Realised gains in the brokerage account pay 15% + the state rate. The standard deduction is always taken (mortgage interest is not itemized). Not modelled: the senior deduction (2025–28), early-withdrawal penalties, RMDs, Roth income limits, depreciation recapture, estate tax.

## Switzerland, Zürich (tax year 2026, `tax/ch/rates-2026.ts`; researched 2026-12-05, homes and tariffs 2026-12-06)
Resident, single, no church tax, city of Zürich by default.

| Item | Value | Source |
|---|---|---|
| Federal direct tax, Grundtarif 2026 | 0 to 15.200 CHF, then 0,77% to 33.200, 0,88% to 43.500, 2,64% to 58.000, 2,97% to 76.200, 5,94% to 82.100, 6,6% to 108.900, 8,8% to 141.500, 11% to 185.100, 13,2% after; 11,5% of all income from 793.900 CHF [bounds from secondary tables; they give ESTV form 58c's 1.497,02 CHF at 82.000] | ESTV form 58c 2026 (estv.admin.ch); lohnnetto.ch (search results, 2026-12-06) |
| Steuerfuss | canton 95% (2026) + city 119% = 2,14 | zh.ch Steuerfüsse; zh.ch press release 2026/06 |
| Zürich Grundtarif 2026 (§ 35, indexed +1,3%) | 0% to 7.000, 2% to 12.000, 3% to 16.800, 4% to 24.800, 5% to 34.500, 6% to 45.700, 7% to 58.800, 8% to 76.400, 9% to 110.400, 10% to 144.100, 11% to 197.400, 12% to 266.700, 13% after [the 8%/10% split derived, ±100 CHF] | Kantonsblatt ZH (estv2.admin.ch/stp/kb/zh-de.pdf); taxrep.ch (search results, 2026-12-06) |
| AHV/IV/EO | 5,3% employee, uncapped | pwc.ch Eckwerte Sozialversicherungen 2026; weka.ch |
| ALV | 1,1% to 148.200 CHF | pwc.ch Eckwerte 2026 |
| NBU (accident insurance) | 1,2% to 148.200 CHF (typical; insurer-specific) | suva.ch Basissätze 2026 |
| Interest deduction | Until 2028: private interest up to investment income (imputed rent and rents included) + 50.000 CHF. From 2029: only in the share of Swiss let property in all assets (taken as the interest on let homes); a first-time buyer may deduct up to 5.000 CHF (10.000 married) falling by a tenth a year [not modelled] | DBG art. 33.1.a, StG ZH § 31.1.a (zh.ch ZStB 31.2); DBG art. 33a new (hypox.ch, hev-zuerich.ch) |
| Eigenmietwert (imputed rent) | Abolished from 1 January 2029 (Federal Council 1.4.2026). Until then on homes in Switzerland you use (main and second): 60–70% of market rent, ≈ 1,95% of market value assumed [UNVERIFIED ratio], less the flat maintenance deduction of 20% (Zürich; federal 10% for buildings up to 10 years old: simplified); taxed as income | admin.ch press release 1.4.2026; srf.ch; Weisung 2026 (zh.ch); ZStB 30.2 |
| Property tax (Liegenschaftssteuer) | none in Zürich | law.ch; ch.ch |
| Shares | private capital gains tax-free | DBG art. 16 para. 3 |
| Property gains tax (Zürich § 225) | Levied by the municipality where the property is, wherever the seller lives; a final tax (no Steuerfuss): 10% on the first 4.000 CHF, 15% next 6.000, 20% next 8.000, 25% next 12.000, 30% next 20.000, 35% next 50.000, 40% above 100.000 (29.400 on 100.000; 69.400 on 200.000). On the tax: +50% if held under a year, +25% under two; −5% after 5 full years, +3 points a year to −50% at 20. No main-home exemption; deferred when reinvested in a Swiss home you live in within a reasonable time (≈ 2 years), in proportion | StG ZH §§ 216.3.i, 225, 226a; zh.ch ZStB 216.3; renovatax.ch; properti.com (search results, 2026-12-06) |
| Wealth tax (Zürich § 47, 2026) | Simple tax 0 to 81.000 CHF, 0,5‰ to 322.000, 1‰ to 726.000, 1,5‰ to 1.371.000, 2‰ to 2.339.000, 2,5‰ to 3.304.000, 3‰ above; × Steuerfuss. Homes at their tax value (Weisung 2026: 70–100% of market value; 80% assumed [UNVERIFIED]); debts deducted; 2nd pillar and 3a exempt; foreign property exempt. No federal wealth tax | Kantonsblatt ZH; taxrep.ch; bdo.ch on Weisung 2026 (search results, 2026-12-06) |
| Buying costs | No transfer tax since 2005; notary 1‰ + land registry 1‰ of the price, mortgage note ≈ 1‰ + 1‰ of the loan [secondary sources; NotGebV not read] | neho.ch; hellerpartner.ch; NotGebV LS 243 |

| Married: federal tariff | Verheiratetentarif (DBG art. 36 Abs. 2) 2026: 0 to 29.700, then 1–13% marginal bands to 941.400, 11,5% of all income from there [start and top: EFD; bands between UNVERIFIED, secondary; they give the published 1.816 at 100.000] | efd.admin.ch (indexation 2026/2027); mein-steuerrechner.ch |
| Married: Zürich tariff | StG ZH § 35 Abs. 2, 2026: 0 to 14.100, then 2–13% [6–10% bounds UNVERIFIED, taxrep.ch] | estv2.admin.ch (kb/zh-de.pdf); taxrep.ch |
| Married: deductions | Two-earner deduction federal 50% of the lower earned income, 8.600–14.100 [UNVERIFIED]; Zürich up to 6.200 [UNVERIFIED]; federal married deduction 2.800 | budgethub.ch citing ESTV; zh.ch Steuerbuch |
| Married: wealth | Zürich § 47 Abs. 2: 161.000 free, then 0,5–3‰ [bounds above 161.000 UNVERIFIED, taxrep.ch] | Kantonsblatt; taxrep.ch |
| Individual taxation | Accepted 8 March 2026 (54,23%); in force 1 January 2032: not modelled | estv.admin.ch, "Individualbesteuerung" |

Not modelled: dividends on the investment account (taxed as income in reality), pillar 3a, lump-sum pension tax, church tax, the professional-expense deductions, the Zürich personal deductions, the first-time buyer deduction from 2029, cantons' new second-home tax from 2029.

### Exchange rates (assumptions)
The engine works in DKK. Swiss, US and Spanish amounts are converted with fixed rates: DKK per € under Markets, DKK per $ and per CHF under Tax; brackets then move with the indexation you set.
