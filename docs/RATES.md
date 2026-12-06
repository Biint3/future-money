# Danish rates used (income year 2026)

Checked 2026-12-05. Amounts are indexed each later year by the user's "threshold indexation" input until a new `rates-YYYY.ts` exists. Note: the government has proposed freezing thresholds from 2027; check before adding 2027 values.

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
| Negative capital income | municipal rate + 8% on the first 50,000 kr (≈33% / 25%) | themis.dk; dinero.dk |
| Aktieindkomst | 27% up to 79,400 kr, 42% above | themis.dk; financer.dk |
| Aktiesparekonto | 17% on yearly gains; cap 174,200 kr (2026) | skat.dk, "Aktiesparekonto" |
| ASK cap 2027–2029 | 257,300 / 334,300 / 514,600 kr (2027 level); from 2028 measured on deposits | Dansk Erhverv and Nordnet, Nov 2026 agreement, **pending legislation** |
| PAL-skat | 15.3% | skat.dk, "Skat af pensionsafkast" |
| Ratepension cap | 68,700 kr a year (deductible); contributions above it go to a livrente | skat.dk/pensionsfradrag, "Fradrag for indbetalinger til pension" (2026) |
| Aldersopsparing cap | 9,900 kr a year (64,200 kr within 7 years of state pension age); no deduction, AM-bidrag withheld, tax-free payout | skat.dk, "Aldersopsparing" (2026) |
| Pension under PBL § 53 A (no deduction) | Contributions taxed as salary (AM-bidrag withheld); yearly return taxed as capital income while fully tax liable to Denmark, computed by the PAL method with losses carried forward (no PAL-skat); payouts tax-free if no deduction was given in Denmark or abroad (documentation required since 2010); employer's consent needed to change a scheme | tax.dk / Juridisk vejledning C.A.10.4.2.3.5 (return as capital income); info.skat.dk SKM on PBL § 53 A, stk. 5 (payouts); SKM2022.30 styresignal (PAL-method return computed by the holder); PFA, "Du skal udstationeres" and its § 53 A guide (no deduction, tax-free payout, employer's signature). Checked 2026-12-06 through search results; the pages could not be fetched from this environment |
| Børne- og ungeydelse (child benefit) | 5,370 kr a quarter at 0–2, 4,248 at 3–6, 3,342 at 7–14; 1,114 kr a month at 15–17; tax-free; cut by 2% of income above 961,100 kr (borger.dk; another borger.dk page says 961,000 kr). The app approximates the income as gross salary + employer pension + pension payouts + state pension, and cuts the total for all children. Indexed like the tax thresholds. | borger.dk, "Børne- og ungeydelse" and "Når din børne- og ungeydelse er nedsat" (2026) |
| Spouses: aktieindkomst threshold | 2 × 79,400 kr = 158,800 kr for a married couple (shared); each spouse has their own ASK and cap | skat.dk, "Aktieindkomst" (2026) |
| Tax-free Danish payouts while living abroad | Aldersopsparing and § 53 A payouts are tax-free in Denmark only. Living abroad, the plan has the country of residence tax them as pension income (Spain: work income on the general scale). Not modelled: Danish withholding (kildeskat) on pensions paid to non-residents, tax treaties, foreign tax credits. Denmark ended its treaty with Spain from 1 January 2009 (people living in Spain before 28 November 2007 are in most cases still covered by it); no new one is in force | skat.dk, "Danish pensions if you move abroad" (section "No double taxation agreement with Spain"). Checked 2026-12-06 through search results; the page could not be fetched from this environment |
| Exit tax on shares (fraflytningsbeskatning) | Moving abroad with shares worth 100,000 kr or more: unrealised gains are taxed as share income as if sold that day. The limit applies per spouse (the app counts the household account). | skat.dk, "Skat af aktier, hvis du flytter fra Danmark"; ABL § 38 (2026) |
| Deferral of the exit tax (henstand) | On by default (`exitDefer`): the tax becomes a balance (henstandssaldo), interest-free, applied for with form 04.065 and a holdings list by 1 July of the year after the move and filed every year after; security only when moving outside the EU and the Nordic countries (not a cost in the app). Selling the shares you left with repays the tax on their gain at the move, less the tax value of a fall in price since (later gains are not taxed by Denmark); once all are sold, the rest lapses. The app sells its single free account pro rata (so each sale repays that share of the balance, an approximation of the two-rate share tax); dividends, which also trigger repayments (less tax paid on them), are not separate from returns, so not modelled; moving back does not end the balance. The balance is shown in the move's event, not counted in net worth. | ABL §§ 39, 39 A; Juridisk vejledning C.B.2.14.2.8 (henstand, henstandssaldo, afdrag); skat.dk form 04.065 (May 2026) |
| Ejendomsværdiskat | 5.1‰ up to 10,018,000 kr, 14‰ above, on 80% of valuation | themis.dk; property-tax summaries of the 2024 reform |
| Grundskyld | municipal promille of land value × 80% (user input) | skat.dk |
| Tinglysning | deed 1,850 kr + 0.6%; mortgage 1,825 kr + 1.45% | standard tinglysningsafgift (verify) |

Assumptions that are user inputs, not law: kommuneskat default 23.39% (Copenhagen, verify), state pension 7,000 kr/month from 70 (rough estimate of the basic amount), return and inflation assumptions.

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
- Investments (the tax-advantaged account, the free account, pension returns) are taxed by the country you live in at the end of the year. A country that taxes the free account only when you sell taxes it that way whatever the setting for Denmark.
- A tax-advantaged account is a national product. When you move away it is closed: its gain that year is taxed by the country you leave, and its value moves into the free account. (Denmark: an ASK requires full Danish tax liability.) Leaving Denmark with shares worth 100.000 kr or more, the exit tax applies (see the table above), paid at once or deferred.
- Homes keep the rules of the country they are in for property taxes and buying costs. A sale gain is taxed by the country you live in on the day of the sale, by its rules.
- Generic country: plain inputs (income tax incl. social contributions, tax on gains when sold, property tax %, buying costs %). No source: they are the user's assumptions.

## Spain (income year 2026, `tax/es/rates-2026.ts`; researched 2026-12-05)
Resident, single, territorio común. Unconfirmed figures are marked [UNVERIFIED] here and in the code.

| Item | Value | Source |
|---|---|---|
| State IRPF scale | 9,5 / 12 / 15 / 18,5 / 22,5 / 24,5% at 12.450 / 20.200 / 35.200 / 60.000 / 300.000 € | guiafiscal.es/irpf/tramos-irpf-2026/; taxdown.es/blog/irpf/tablas-irpf |
| Madrid regional scale | 8,5 / 10,7 / 12,8 / 17,4 / 20,5% at 13.362,22 / 19.004,63 / 35.425,68 / 57.320,40 € (0,5-point cut only from 2027) | taxdown.es/irpf/tramos-tablas-irpf-madrid; BOCM consolidated Decreto Legislativo 1/2010 (middle thresholds partly seen) |
| Catalonia regional scale | 9,5% to 12.500 €, then 12,5 / 16 / 19% [UNVERIFIED middle brackets], 21,5 / 23,5 / 24,5 / 25,5% at 53.000 / 90.000 / 120.000 / 175.000 € | taxdown.es/irpf/tramos-tablas-cataluna; naciodigital.cat |
| Other regions | escala supletoria: regional = state scale | guiafiscal.es (state scale × 2) |
| Savings scale | 19 / 21 / 23 / 27 / 30% at 6.000 / 50.000 / 200.000 / 300.000 € (30% from 2025) | guiafiscal.es; Ley 7/2024 (sede.agenciatributaria.gob.es) |
| Mínimo personal | 5.550 € (taxed at the scale and subtracted) | sede.agenciatributaria.gob.es, manual IRPF, mínimo personal y familiar |
| Otros gastos deducibles | 2.000 € (art. 19.2.f LIRPF) | sede.agenciatributaria.gob.es, manual IRPF 2023, art. 19.2.f |
| Work-income reduction (art. 20) | 7.302 € to 14.852 €; −1,75 per € to 17.673,52; 2.364,34 − 1,14 per € to 19.747,50; only if other income ≤ 6.500 € [UNVERIFIED for 2026] | sede.agenciatributaria.gob.es, manual IRPF 2024, fase 3; supercontable.com |
| Employee social security | 6,5% (4,7 + 1,55 + 0,1 + 0,15) up to 61.214,40 € a year; solidarity share 0,21% above (middle tier) | Orden PJC/297/2026 (boe.es); wolterskluwer.com bases 2026; bbvamijubilacion.es |
| Pension plan deduction | 1.500 € own; 10.000 € with an employer plan; ≤ 30% of net work income | vidacaixa.es; coverflex.com; ocu.org |
| IBI (property tax) | ≈ 0,3% of market value: 0,4–1,1% of a cadastral value of about half the market value [UNVERIFIED ratio] | TRLRHL art. 72 (hacienda.gob.es); guiafiscal.es/glosario/ibi |
| ITP (transfer tax, resale) | Madrid 6%, Catalonia 10%, other 8% (middle of 6–13%) | guiafiscal.es/patrimonio/itp; idealista.com; raisin.com |
| Notary, registry, gestoría | ≈ 1,5% [rule of thumb, UNVERIFIED] | administracion.gob.es |
| Main-home gain | exempt if reinvested in a new main home or sold after 65 (assumed) | art. 38.1 and 33.4.b LIRPF (sede.agenciatributaria.gob.es) |

Not modelled: the 2026 minimum-wage credit (DA 61ª), age supplements to the mínimo, wealth tax (Madrid: nothing below ≈ 3,7 M €), plusvalía municipal (put it in selling costs), imputed income on empty second homes, the savings/general offset of losses. Spain does not index its brackets automatically; the indexation under Tax applies to every country.

## United States (tax year 2026, `tax/us/rates-2026.ts`; researched 2026-12-05)
Single filer, federal rules plus a flat state income tax you enter.

| Item | Value | Source |
|---|---|---|
| Ordinary brackets | 10 / 12 / 22 / 24 / 32 / 35 / 37% at 12.400 / 50.400 / 105.700 / 201.775 / 256.225 / 640.600 $ | irs.gov newsroom, 2026 inflation adjustments (Rev. Proc. 2025-32); taxfoundation.org 2026 brackets |
| Standard deduction | 16.100 $ | Rev. Proc. 2025-32 |
| Long-term gains | 0% to 49.450 $, 15% to 545.500 $, 20% above (stacked on ordinary income) | Rev. Proc. 2025-32 §4.03; kiplinger.com |
| NIIT | 3,8% above 200.000 $ (not indexed) | irs.gov/taxtopics/tc559 |
| FICA | 6,2% to 184.500 $; Medicare 1,45%; +0,9% above 200.000 $ (not indexed) | ssa.gov 2026 COLA fact sheet; irs.gov/taxtopics/tc560 |
| Taxable Social Security | 50% above 25.000 $, 85% above 34.000 $ of provisional income [formula UNVERIFIED] | aarp.org; IRS Pub. 915 |
| Roth IRA | 7.500 $ a year | irs.gov newsroom, 401(k) limit 24.500 $ / IRA 7.500 $ for 2026 |
| §121 home sale exclusion | 250.000 $ (single; not indexed) | irs.gov/taxtopics/tc701; Pub. 523 |
| Buying costs | 3% incl. lender fees [rule of thumb] | bankrate.com; americanbanker.com |
| Property tax | your rate; default 1% (national average ≈ 0,9%) | taxfoundation.org; eyeonhousing.org |

Assumptions: own pension contributions are a traditional 401(k) (no income tax, FICA due); the 24.500 $ limit is not enforced. Realised gains in the brokerage account pay 15% + the state rate. The standard deduction is always taken (mortgage interest is not itemized). Not modelled: the senior deduction (2025–28), early-withdrawal penalties, RMDs, Roth income limits, depreciation recapture, estate tax.

## Switzerland, Zürich (tax year 2026, `tax/ch/rates-2026.ts`; researched 2026-12-05)
Resident, single, no church tax, city of Zürich by default.

| Item | Value | Source |
|---|---|---|
| Federal direct tax, Grundtarif | 0 to 15.200 CHF, then 0,77 / 0,88 / 2,64 / 2,97 / 5,94 / 6,6 / 8,8 / 11 / 13,2%; 11,5% of all income from 793.400 CHF (2025 tariff, not indexed for 2026; checked at 60.000 = 671 CHF) | ESTV circulars 2-215-D-2025 and 2-210-D-2024; admin.ch |
| Steuerfuss | canton 95% (2026) + city 119% = 2,14 | zh.ch Steuerfüsse; zh.ch press release 2026/06 |
| Zürich Grundtarif | 0% to 6.900, then 2–13% [UNVERIFIED: 2023–25 tariff from memory, about 0,1 point low against an official check; replace from ZStB 34.1] | zh.ch steuerbuch ZStB 34.1 (to read) |
| AHV/IV/EO | 5,3% employee, uncapped | pwc.ch Eckwerte Sozialversicherungen 2026; weka.ch |
| ALV | 1,1% to 148.200 CHF | pwc.ch Eckwerte 2026 |
| NBU (accident insurance) | 1,2% to 148.200 CHF (typical; insurer-specific) | suva.ch Basissätze 2026 |
| Mortgage interest deduction | up to investment income + 50.000 CHF [UNVERIFIED cap], until 2028 | DBG art. 33 |
| Eigenmietwert (imputed rent) | abolished from 1 January 2029; until then ≈ 65% of a 3% market rent less 20% maintenance, at an assumed 25% marginal rate | srf.ch (vote 28.09.2025; Federal Council 1.4.2026); zkb.ch |
| Shares | private capital gains tax-free | DBG art. 16 para. 3 |
| Property gains tax (Zürich §225) | 10% to 40% on the gain [UNVERIFIED widths]; −5% after 5 years, −3 points a year, −50% from 20 | zh.ch Grundstückgewinnsteuer; comparis.ch; zkb.ch |
| Buying costs | no transfer tax; notary + registry ≈ 0,2% of the price, mortgage note ≈ 0,1% of the loan [UNVERIFIED] | zkb.ch; neho.ch; comparis.ch |

Not modelled: wealth tax (about 0,1–0,6% of net wealth a year in Zürich), dividends on the free account (taxed as income in reality), pillar 3a, lump-sum pension tax, church tax, the professional-expense deductions.

### Exchange rates (assumptions)
The engine works in DKK. Swiss, US and Spanish amounts are converted with fixed rates: DKK per € under Markets, DKK per $ and per CHF under Tax; brackets then move with the indexation you set.
