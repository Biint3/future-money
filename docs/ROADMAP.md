# Roadmap

## v1: done (this commit)
- Monthly engine: salary, own and employer pension, spending, cash buffer, investing into ASK (aktiesparekonto, share savings account) up to its cap and then a free investment account, retirement phase with withdrawals, pension payouts, state pension.
- Danish 2026 tax module (bund/mellem/top/top-top, AM-bidrag, employment deductions, negative capital income relief, aktieindkomst 27/42, ASK 17% with cap schedule, PAL 15.3%, ejendomsværdiskat, grundskyld, tinglysning) and a flat-rate template system.
- Housing: purchase year, down payment, realkredit (mortgage credit) loan with bidragssats (lender margin) and interest-only years, bank loan, price growth, owner costs, property taxes, interest deduction via capital income.
- UI: € / DKK, today's money vs. nominal, stacked net worth by account with milestones (financial independence, 1 M€, debt-free, retirement, purchase), income-use bars, year-by-year table, model check, rules list, undo/reset, inputs saved in the browser.
- Spreadsheet replica proving the arithmetic.

## Housekeeping (do first)
1. ~~Type `src/ui/main.ts` (remove `@ts-nocheck`), split it into `inputs.ts`, `charts/*.ts`, `format.ts`, `state.ts`.~~ Done.
2. ~~GitHub Actions: `npm ci && npm test && npm run typecheck` on push.~~ Done: `.github/workflows/ci.yml`.
3. ~~Move the field definitions (labels, units, groups) into one typed schema used by both the form and validation (min/max, warnings for impossible values).~~ Done: `src/ui/schema.ts`. Also fixed decimal inputs (typing 2.6 in a % field used to store 26%).

## v2: uncertainty, cash flow, housing detail
1. ~~**Monte Carlo**~~ Done (except the target-net-worth probability, which needs a target input; moved to v3 insights). In a Web Worker: 1,000 seeded runs with `run(inputs, { seed })`. Fan chart of net worth with P10 / P25 / P50 / P75 / P90 bands (today's money by default). Headline figures: probability of reaching a target net worth by an age, probability that money lasts to the end age, P10 and P90 financial-independence ages. Correlate stock and pension returns (one shared shock plus noise) rather than independent draws.
   - ~~**Housing timeline**~~ Done (pulled forward from item 5): any number of homes, owned today or bought later, overlapping allowed; use as home / summer house / let home; selling with costs, sale proceeds funding a purchase the same year; price entered in today's money and grown to the purchase year; rent paid only while you don't live in a home you own; rental surplus and a let home's sale gain taxed; old saved inputs migrated. Home cards with folded sections, live read-outs (cash needed, loan-to-value, first-year monthly cost) and typical-cost presets.
   - ~~**Dated timeline**~~ Done: the plan starts today and runs month by month, split on the day of each event; date of birth instead of start year and age; purchase and sale dates instead of years; net worth chart month by month with the events on their dates. Saved inputs from earlier versions are migrated (years become 1 January).
   - ~~**Home prices in Monte Carlo**~~ Done: one national home price shock per month, correlated with stocks (inputs: home price volatility and correlation).
2. ✅ Done (2026-12-06): **Yearly cash flow Sankey** with a year slider (`src/ui/flows.ts`, balanced to the change in cash; the remainder is cash interest). Originally planned as: gross income → AM-bidrag, income tax, pension contributions → housing (interest, bidrag, principal, property taxes, owner costs), living, investing (ASK, free account), cash. Retirement years show withdrawals and pension payouts as sources.
3. ✅ Done (2026-12-06, first part): **Housing breakdown** per home: yearly costs by type (interest, bidrag, property taxes, running costs, repayment), loan-to-value at purchase / 60% / repaid, totals, and buying vs. renting at your rent input (a second run without the home; `src/ui/housing.ts`). Still open: home value with its Monte Carlo band. Originally planned as: per home, mortgage schedule chart (interest vs. principal vs. bidrag per year), equity build-up, loan-to-value over time, home value with its Monte Carlo band, the real cost of owning vs. renting the same home (rent-vs-buy comparison with the money not spent on a down payment invested instead).
4. ✅ Done (2026-12-06): **Tax view**: stacked tax by type per year (follows the zoom), today's average and marginal rate on salary, and the extra salary that reaches mellemskat / topskat (`src/ui/taxview.ts`, tested by hand).
5. ✅ Done (2026-12-05): **Fixed-rate vs. variable mortgage** options (F1/F3/F5 style rate paths), refinancing (omlægning) with costs. (Selling is done, see the housing timeline above.)
6. ✅ Done (2026-12-06): **Pension types** (`alderYearly`, `alderNow`, `pensionPayout`; tests in `tests/pension.test.ts`). Payout age is still an input, not linked to the state pension age. Originally planned as: split ratepension, livrente and aldersopsparing with their caps (68,700 kr ratepension, 9,900 kr aldersopsparing in 2026) and payout taxes; payout age linked to the state pension age.

## v2.7: work periods (done)
- ~~**Breaks and job changes**~~ Done: any number of breaks (sabbatical, parental leave, studies: no salary, living costs go on, investing and pension contributions pause) and job changes (own raise and pension rates). After a break the salary resumes as if you had kept working, or at its level when the break started. A job change starts from your projected salary that day (also right after a break) or from a new amount in today's money. Shown on the timeline.

- ~~**Zoom into years**~~ Done: presets (whole plan, next 5 or 10 years, around retirement), from/to year boxes, a slider and Ctrl + scroll on the net worth chart; one range for all three timeline charts, with year labels when zoomed in.

## v3: scenarios and insights
1. ✅ Done (2026-12-06, without the link): **Scenarios**: pick a saved plan under the net worth chart; it is re-run from today and drawn as a dashed total, with a table of net worth at retirement and at the end, FI and debt-free ages (`src/ui/scenario.ts`). The shareable `#hash` link is left out for privacy (figures in URLs). Originally planned as: save named input sets ("buy 2028", "retire at 55", "+2,000 kr/month to ASK"), overlay up to four on one chart, table of key differences. Shareable via a compact `#hash` (no personal data in URLs unless the user chooses).
2. ✅ Done (2026-12-06): **Sensitivity (tornado) chart** ("What moves the needle", `src/ui/sensitivity.ts`): net worth at retirement in today's money for each input nudged down and up, deterministic re-runs computed after the inputs settle. Originally planned as: net worth at 60 (or FI age) for ±1 point on each key input: return, inflation, salary growth, savings, retirement age, mortgage rate, home price growth.
3. ✅ Done (2026-12-06): **How you get there** waterfall (`src/ui/waterfall.ts`): today's net worth + income − income tax − living − housing (not repayments) − investment taxes + home prices above inflation + the remainder (returns above inflation, less buying and selling costs) = net worth at retirement; in today's money or nominal. Originally planned as: wealth decomposition waterfall: final net worth = own contributions + employer pension + market growth + home price growth − taxes (by type) − inflation erosion.
4. ✅ Done (2026-12-06): **Insights** above "What moves the needle" (`src/ui/insights.ts`): saving 1.000 kr / 100 € more a month, retiring 2 years earlier, each planned home's effect on financial independence, spending 10% less; warnings stay in the alerts. Not done: moving money from the free account to ASK. Originally planned as: insights panel with generated sentences, each backed by a re-run of the engine:
   - "Every extra 1,000 kr/month invested now adds X at 60 (today's money)."
   - "Moving Y from the free account to ASK saves Z in tax over your life."
   - "The home purchase moves financial independence by ±N years."
   - "Retiring 2 years earlier costs X; the probability money lasts drops from A% to B%."
   - Warnings: cash below buffer, ASK cap reached, money running out, loan-to-value above 80% after a price fall.
5. **Import from the spreadsheet**: drop the Money_check .xlsx (SheetJS, client-side only) to prefill inputs from the "Future charts" sheet.
6. ~~**Actuals vs. plan**~~ Done: check-ins (real balances on any date, from the form in one click or entered for another date) and saved plans (up to 10, each keeping its inputs and its month-by-month median net worth). A chart and a table compare each check-in with what each plan projected for that day.
   - ~~**Cloud save**~~ Done: in Claude, the inputs, settings, check-ins and plans are kept privately in the signed-in account (the artifact's per-user storage), and the newer of the browser and account copies wins when the page opens. Elsewhere the browser copy alone is used.
7. ✅ Done (2026-12-05): **More tax systems**: Spain (Madrid, Catalonia, other regions), the United States (federal + a flat state rate) and Switzerland (Zürich), plus a generic country with plain assumptions. Next: Zürich tariffs from the official table, Swiss wealth tax, US 401(k) limits, more cantons and states.
   - ~~**Moving country on a date**~~ Done: moves, and job changes abroad, switch the tax rules from that day; part years are taxed per country; the tax-advantaged account closes when you leave; homes keep their own country's rules.

## Later ideas
- Couples: two incomes, joint progression limits (aktieindkomst 158,800 kr for spouses), shared housing.
- Children costs and børnepenge (child benefit).
- Export: CSV of the yearly table, PNG of charts, PDF summary.
- Installable PWA with offline support.
