# Overnight work log (5–6 December 2026)

Requested: cloud save tied to the user's email, historical check-ins to compare plans with real life,
a UI/UX review, then every remaining roadmap item. One item per commit; `npm test && npm run typecheck`
green before each; `npm run build:single` and the artifact republished after each.

Order:
1. Cloud save (artifact `db`, private per signed-in Claude account) with browser fallback.
2. Check-ins and saved plans: actual balances on dates vs. what saved plans projected (roadmap v3.6).
3. UI/UX review findings (P1 and quick wins).
4. v2.2 Sankey, v2.3 housing breakdown, v2.4 tax view, v2.5 fixed/variable mortgages and refinancing,
   v2.6 pension types, v3.1 scenarios, v3.2 tornado, v3.3 waterfall, v3.4 insights, v3.5 spreadsheet
   import, v3.7 Spain tax module, later ideas (couples, children, export, PWA).

## Progress
- Cloud save and Plan vs. reality (v3.6): `cloud.ts`, `tracking.ts`, `trackPanel.ts`; artifact declares `db` and `user`. Checked with a stand-in host: saves to the account, a new browser picks the account copy up, no host falls back to the browser.
- Net worth today card (user request): the form's balances added up, liquid, pension, home equity, a composition bar in the chart's colour order, and a breakdown table. `today.ts`, `balancesToday` in `tracking.ts`.
- Work periods (user request): breaks and job changes with their own raise and pension rates; a job after a break starts from the projected salary. `engine/career.ts`, `ui/career.ts`, 15 hand-computed tests.
- Home equity question (user): not a bug. Default price growth 2,5% equals inflation, so in today's money home values are flat; the card and caption now say so; tests pin the growth.
- Zoom into years (user request): `zoom.ts`, presets, year boxes, slider, Ctrl+scroll, shared by the three timeline charts.
- Countries, step 1 (user request): residence timeline from moves and jobs abroad, part-year income tax per country, wrapper closed on leaving, homes by country, generic country with plain inputs. Spain, US and Switzerland rates being researched.
- UX review P1 batch: verdict headline + four KPIs, chart 1 (no hover fading, horizontal event labels, milestone pills, tooltip in stack order), form opens Timeline/Income/Spending/Savings, first-visit banner, Undo disabled when empty, phone bar with Edit inputs / Results, 'Plan to age', 14 px notes, wider selects.
- v2.5 mortgages: fixed or variable (reset every 1/3/5 years to a later rate, drawn in Monte Carlo), refinancing on a date with its cost. 6 hand-computed tests. Monte Carlo 1.000 runs ≈ 0,4–0,5 s warm.
- Countries, step 2: Spain, United States, Switzerland (Zürich) tax modules with 2026 rates and sources, 19 hand-computed tests; per-country settings show only for countries in the plan; account, pension and home wording follow the country; rules tab per country. Unverified figures (Zürich tariffs, some Catalonia brackets) flagged in code, RATES.md and the app.
- Design review 2, P1: verdict separates a cash gap before retirement from running out in retirement (engine: ranOutRetired, gap; Monte Carlo pGap), one merged alert with amount and months; owned homes prefill loans with a check line; numbered event lines with a key, breaks as shaded bands, end labels hidden when zoomed and kept apart; retirement age at or below today's age warns; decimal comma and real minus in money; 'Other country (flat rates)'; even separators; Got it remembered; zero rows hidden in today card.
- Review 2, P2: zoom ticks agree across charts (age / year at each year's end), every 5th age on all charts, minimum 2-year range, range kept between visits, hint moved to a tooltip, taller slider; Danish number format in the rules tab and fan caption.
- 00:05 Today card compact; Plan vs. reality: verdict sentence, Undo after delete, 'Update my balances' form that records a check-in and updates the inputs in one step.
- 00:07 Save status is one short line (no email shown); Export to a file / Import a file (inputs, check-ins, plans) via the artifact downloads capability.
- 00:10 Review P3: Undo names what it undoes; year table follows the zoom with Net worth third; phone bar shows the chance the money lasts; break bands in the income chart.
- 00:12 Plan vs. reality: compare check-ins with one chosen plan (Projected / Difference columns), check-in tooltip lists every plan, past check-in form prefilled, 'right on' when the difference rounds to 0.
- 00:13 Tax group: one folded card per country in use, with a one-line summary (municipal 23,39%, church 0%); labels no longer repeat the country.
- 00:16 Round-1 leftovers: income chart gets its own validated colour ramp and 'Left to save (below 0: drawn from savings)'; units as suffixes inside inputs; input borders ≥3:1, focus ring in ink, 44 px targets, tabs with tabpanels and arrow keys, dark error text contrast.
- 00:19 v2.2: Sankey of one year's money flows with a year slider; flows balance to the change in cash (tested on every year of the example).
- 00:20 v2.4: Taxes chart by type per year, today's average and marginal rate, distance to mellemskat/topskat.
- 00:23 v2.3: Housing card per home (costs by type, loan-to-value milestones, buy vs. rent at the rent input); [hidden] always hides.
- 00:25 v3.2: 'What moves the needle' tornado chart (7 inputs nudged ±, net worth at retirement in today's money).
- 00:27 v3.1: compare with a saved plan on the net worth chart (dashed total + difference table).
- 00:29 v3.4: insight sentences (save more, retire earlier, home vs. FI, spend less), each from a re-run.
- 00:31 v3.3: 'How you get there' waterfall from today's net worth to retirement (adds up exactly, tested real and nominal).
- 00:45 v2.6: pension types (ratepension cap 68.700 kr with the excess to a livrente, "for life" payout, aldersopsparing 9.900 kr: AM at deposit, no deduction, tax-free payout).
- 00:58 v3.5: prefill from a spreadsheet (.xlsx via Import a file; built-in zip/XML reader, label matching, a dialog to tick each value).
- 01:05 Export: the yearly table as CSV (every year, 29 columns, semicolon-separated, in the chosen currency and basis).
- 01:15 Children: dates of birth (planned too), costs to 18, børne- og ungeydelse by age band with the income cut (tests by hand).
- 01:25 Housing: each home's value range across the simulated markets (McSummary.homes), as a sentence in the housing card.
- 01:40 Couples: a partner's salary, pension and taxes (own tax calculation), married in Denmark doubles the aktieindkomst threshold and the ASK cap.
- 01:55 Design review of the new parts applied: phone import dialog and compare table, pension select wording, aldersopsparing limit warning, children list order and dates, 44px touch targets, European axis labels (1,5 M), stacked milestone labels, tornado step sizes, insight wording, rent-only Sankey, CSV unit once.
- (day) v4: clickable timeline events with their consequences, Danish exit tax on moving abroad, earliest age to stop working and live from investments.
- 01:12 Applied the design review of the events: the panel sits under the chart, the table fits a phone, keyboard and screen reader support (Escape, focus back, aria-expanded, captioned table), a red loss colour with ▲/▼, "no debt" / "not reached" instead of dashes, a confirmation after "Stop working at", staggered event numbers on phones, and a stop-working age past the plan's end is an error.
- 04:34 Guardrails: an option to spend less in retirement while markets are down (cut 10% a year when investments are 20% below the plan's path, down to a floor; back up within 10%). The range of outcomes says how often spending is cut and how deep; the median path is unchanged.
- 04:37 Save chart as PNG under every chart: title above, date, currency and basis below, in the current theme; through Claude's downloads in Claude, a normal download elsewhere.
- 04:39 An open event draws the plan without it on the net worth chart as a dashed line; focus stays on the event button while the chart redraws.
- 04:42 Design review of guardrails applied: the note under Range of outcomes shows the gain (chance with and without guardrails, from a second batch of runs with the other rule) and the cost; shorter options, a full-width select, help text in the form, a clearer floor label, a 100% floor message, red/green for age differences, phone bar no longer covers the last lines.
- 04:44 Event panel: "Edit this" jumps to the input behind the event (home date, career card, age field, child), and previous / next event buttons keep focus for keyboard use.
- 08:19 Headline is now the plan's milestones (1 M€ at, financially independent at, could stop working at); the 1 M€ age is back as a KPI with its age in good and bad markets.
- 08:50 Scenarios step 1: scenarios kept as changes to the baseline, today's facts shared, saved with the plan (browser, account, export) and covered by Undo; no UI yet.
- 09:20 Events move on the chart: drag the handle under an event line (dates snap to the 1st of a month, ages to a birthday; a break moves whole, or by its start and end when zoomed in); Move buttons in the event panel do the same from the keyboard.
- 09:40 Scenarios: homes and work changes get stable ids; a scenario changes them field by field (and adds or leaves out items, and planned children), so baseline edits to the fields it left alone still reach it.
- 09:55 Design review of event dragging applied: breaks move by whole months, a swipe or Escape moves nothing, the Moved note sits under the event list with its own Undo, handles show their event number (stacked ones with a leader), bigger handles and gaps on touch, Move rows say where the event is now, the panel no longer re-announces itself.
- 10:40 Scenarios step 2: the scenario bar (switch, new, rename, duplicate, clear, delete with Undo), editing through the active plan with "Baseline: x ↺" chips, group counts, added badges and "Bring it back" stubs, today's figures read-only, KPIs compared with the baseline, market warning; imports and loaded plans go to the baseline.
- 11:05 Design review of the scenario bar applied: focus kept on phones and after Undo/Clear, long names no longer push the count out of the chip, one row of chips, the chance figure compared in points (simulations cached per plan, so switching back is instant), same ages say nothing, locked selects aria-disabled with their note read out, 'Edit in the baseline' says where you went, a filled pill for the scenario name above the headline.
- 11:45 Scenarios step 3: compare up to 3 other plans on the net worth chart (one line pattern each, end labels), a side-by-side table against the first column with Switch to and Make … the baseline (old baseline kept as a scenario), a saved plan as a frozen line, and Wide charts.
- 12:20 Design review of compare applied: the table's chance column fills in as simulations finish, no sideways page growth on phones, focus kept after Wide charts / a saved plan / Make … the baseline, each plan keeps its line pattern when others are unticked, halos under compared lines, the plan without an event drawn thin and grey, event lines solid, tooltip swatches, wrapping headers and a sticky first column, the limit said as soon as it is reached, Make … the baseline explained, Wide charts in the chart heading, Save as PNG under the chart.
- 12:20 Scenarios step 4: each compared plan and the baseline get their own simulated markets in the background (the plan shown first); the chance comparisons fill in and the range chart shows the other plans' medians.
- 12:45 Scenarios step 5: ready-made what-ifs in the scenario bar (one click each) and "Try as a scenario" on saved plans (their choices against today's baseline, with Undo).
- 13:05 Design review of the per-plan simulations applied: the fan chart keeps all its end labels apart (a compared median ending next to the Median shares its label; none when zoomed in), the Median is drawn on top, compared medians get halos, the key and caption say the bands are the plan you're on, the tooltip lists the medians with their patterns, redraws for background results are not animated, background runs skip the second spending-rule simulation (no worker restarts), progress is shown but not read out every 10%, the phone table's header corner is sticky, the first row's label is shorter, and boxes past the compare limit look disabled.
- 13:25 Design review of the shortcuts applied: ready-made what-ifs carry their values in the name ("Retire at 62", "Returns 6% and 4,5%" with ⚠ as a market assumption, not offered below the inputs' minimum), have Undo, wrap and are 44 px on phones; the ⋯ menu waits while a new scenario is named; long names are cut at a word; the phone plan select flags market changes. "Try as a scenario" makes nothing when the saved plan matches the baseline or the limit is reached (said in the card), says it in one line, and goes up to the results; "Load its inputs" is now "Make it my baseline", with a note on the difference.
