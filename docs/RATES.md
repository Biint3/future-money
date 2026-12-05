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
| Ratepension cap | 68,700 kr | skat.dk, "Fradrag for indbetalinger til pension" (not yet enforced in the engine) |
| Aldersopsparing cap | 9,900 kr (64,200 kr within 7 years of state pension age) | skat.dk (not yet modelled) |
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
- A tax-advantaged account is a national product. When you move away it is closed: its gain that year is taxed by the country you leave, and its value moves into the free account. (Denmark: an ASK requires full Danish tax liability.) Exit taxes on unrealised gains (Danish fraflytterbeskatning) are not modelled.
- Homes keep the rules of the country they are in for property taxes and buying costs. A sale gain is taxed by the country you live in on the day of the sale, by its rules.
- Generic country: plain inputs (income tax incl. social contributions, tax on gains when sold, property tax %, buying costs %). No source: they are the user's assumptions.
