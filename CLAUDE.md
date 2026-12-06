# future-money

Net worth projection web app: a monthly simulation of salary, spending, investing, pension and a home purchase under Danish tax rules, with charts and insights. Started from the owner's spreadsheet ("Future calculation" sheet). Roadmap (what was built): `docs/ROADMAP.md`. Everything not built yet: `docs/IDEAS.md` (move an idea to the roadmap once done). Rates and sources: `docs/RATES.md`. Every assumption with its status and when to recheck it: `docs/ASSUMPTIONS.md` (update it with any rule change). Going public (hosting, privacy, readiness): `docs/PUBLIC.md`.

## Commands
- `npm run dev`: local dev server
- `npm test`: Vitest (engine + spreadsheet replica). Must pass before every commit.
- `npm run typecheck`
- `npm run build:single`: one self-contained `dist/index.html`, used to publish the app as a claude.ai artifact, plus `dist/_headers` (security headers for a static host, `scripts/headers.mjs`)
- Deploy: every push to `main` deploys plan.kontoro.app (`.github/workflows/deploy.yml`: tests, build, `wrangler deploy`; Cloudflare secrets in the repository settings). So: merge `main` into a branch before its PR, and only merge to `main` what should go live. By hand: `npm run deploy` (after `npx wrangler login`). Hosting notes: `docs/PUBLIC.md` §1 (d)

## Layout
- `src/engine/`: pure TypeScript, no DOM. Everything numeric lives here and is unit-tested.
  - `simulate.ts`: from the start date (today in the app) by calendar month, split on the day of any event (purchase, sale, birthdays, a partner's or child's dates); flows prorated by days. Taxes withheld on an estimate, trued up each 31 December.
  - `career.ts`: where you live (`residence`: moves and jobs abroad) and work segments from today's job, breaks and job changes (`careerSegments`, `pathSalary`); the simulation reads the salary and pension rates from them. The partner's work runs on the same segments (`partnerWork`: their job as today's job, `partnerCareer` as the steps, no moves).
  - `dates.ts`: integer day numbers and calendar maths (no `Date` objects in the loop). Dates are ISO strings in inputs.
  - `tax/`: one folder or file per tax system (`dk`, `es`, `us`, `ch`, `flat` for the generic country), behind the `TaxSystem` interface in `types.ts`; `brackets.ts` has the shared progressive-table helper. Register new systems in `tax/index.ts`. Non-DKK constants are in local currency and converted with the exchange-rate inputs.
  - `tax/dk/rates-YYYY.ts`: dated constants. A new income year gets a new file; don't edit old years.
  - `statePension.ts`: the folkepension share by years lived in Denmark, and Spain's contributory pension with EU pro rata (pure, tested).
  - `montecarlo.ts`: seeded runs → percentile bands, probability money lasts, FI-age percentiles. `run(inputs, { seed })` draws correlated stock, pension and home price shocks (`retCorr`, `homeCorr`).
  - `migrate.ts`: upgrades inputs saved by older versions (e.g. the v1 single purchase into `homes`). Keep old formats loading.
  - `replica.ts`: reproduces the original spreadsheet. Keep it unchanged; it proves the arithmetic.
  - `defaults.ts`: example inputs only. `src/defaults.local.json` is read by the dev server only; `scripts/check-public.mjs` (run after every build and in CI) fails a build containing its values.
- `src/ui/`: the page (ECharts), fully typed.
  - `schema.ts`: every input field (label, unit kind, group, min/max) plus cross-field checks and sanitizing of saved inputs. Pure and unit-tested; add new inputs here.
  - `format.ts`: money/percent formatting, European number parsing, the `View` (currency, real vs. nominal). Pure.
  - `state.ts`: app state, localStorage, undo. `cloud.ts`: private copy in the signed-in Claude account (artifact `db` + `user`; docs `data/users/<id>/state` with inputs and scenarios, and `/track`), newer copy wins. `scenarios.ts`: the baseline and what-ifs kept as what they change (plain inputs; homes and work changes by id, field by field; planned children), today's facts shared (pure, tested). Homes and work changes carry an `id` for this; `schema.ts` fills missing ones. `scenarioBar.ts`: the bar of plans, ready-made what-ifs (`starters` in `scenarios.ts`), saved plans tried as scenarios, and the editing strip; `scenarioForm.ts`: chips, locks and stubs drawn over the form in a scenario; `scenarioText.ts`: what a scenario changes in words and the KPI comparison (pure, tested). `S.base` is the baseline, `S.inp` the plan shown and edited; `save()` turns edits of a scenario into its changes. `adoptChange` ("Use in baseline") makes one change of a scenario the baseline's. `compare.ts`: key figures of two runs side by side, and of several plans in the side-by-side table (pure, tested); `charts/dashes.ts`: the line patterns of compared plans. `tracking.ts`: check-ins and saved plans (pure, tested). `trackPanel.ts`: the Plan vs. reality card. `today.ts`: the "Where you stand today" card. `zoom.ts`: the shared year range of the timeline charts (pure range maths tested). `inputs.ts`: the form. `homes.ts`: the home cards (any number of homes). `career.ts`: break and job change cards, yours (`c0_…`) and the partner's (`pc0_…`, under Partner). `children.ts`: children's dates of birth. `summary.ts`: headline, KPIs, alerts, and the strip at the top with what the last edit changed for 10 seconds, the same chips on the key figures (`miniChanges`, `trackMini`, pure, tested). `taxNames.ts`: tax and contribution names by the countries a plan lives in (pure, tested). `flows.ts`: one year's money flows for the Sankey (pure, tested). `backup.ts`: export/import file (pure, tested). `printSummary.ts`: the one-page summary printed or saved as PDF (rows and markup pure, tested). `csv.ts`: the yearly table as CSV (pure, tested). `png.ts`: a chart as a PNG with its title (file name pure, tested). `eventInfo.ts`: what a timeline event does and the plan without it (pure, tested). `eventMove.ts`: which input a dragged or nudged event changes and where it may land (pure, tested); `charts/eventDrag.ts` draws the drag handles on the net worth chart. `stopWork.ts`: earliest age to stop working, the first year retired, the guardrails sentence (pure, tested). `xlsx.ts` + `sheetImport.ts`: read an .xlsx and match its labelled values to inputs (pure, tested). `kontoro.ts`: Kontoro's balances snapshot read into today's balances and check-ins (pure, tested; format in `docs/KONTORO.md`, the schema is the contract with the Kontoro repository: a change is a new version, old ones keep reading); `kontoroDialog.ts`: its dialog. `panels.ts`: table and static tabs.
  - `datePicker.ts`: every date field (dd.mm.yyyy text box + calendar: month and year menus, ±1 and ±10 years, keyboard; a bottom sheet on phones), in place of the browser's date input; `dateText.ts`: typed short forms, arrow-key steps and the month grid (pure, tested). Render date fields with `dateInputHtml` and set them with `setDateValue`.
  - `charts/*.ts`: one file per chart; `charts/theme.ts` resolves CSS colours so both themes work.
  - `mc.ts` + `mc.worker.ts`: Monte Carlo in an inline Web Worker (`?worker&inline`, so `build:single` stays one file), falling back to main-thread chunks if workers are blocked.
  - `main.ts`: wiring only. On plan.kontoro.app it also adds the manifest and registers `public/sw.js` (the offline copy; keep its cache name in step when its file list changes).
- `index.html`: markup and CSS.

## Conventions
- Engine amounts are **DKK, nominal**. Currency (€/DKK) and real vs. nominal are display concerns only. The UI converts at the input and output edges.
- Rates are decimals (`0.075`), never percentages, inside the engine.
- Dates are ISO `YYYY-MM-DD` inside the engine and `dd.mm.yyyy` in the UI (date fields too, whatever the browser's locale). Ages are birthdays of `birthDate`. Year rows carry `priceIndex` for flows and `deflator` for balances.
- Every tax constant has a source line in `docs/RATES.md`. When a rule is pending legislation (e.g. ASK cap 2027+), say so in code and in the UI.
- Formatting: European/metric. Thousands separator `.` for DKK inputs, `M €` / `M kr` for compact figures. No imperial units anywhere.
- Danish terms in the UI get an English gloss on first use, e.g. "fællesudgifter (association charges)".
- **Privacy: this repo is public.** Never commit real personal figures (salary, balances, addresses). Personal defaults go in `src/defaults.local.json` (gitignored); the browser keeps user inputs in localStorage, and in Claude a private per-account copy (never in the repo).
- Charts: one y-axis per chart (no dual axes), validated colour order cash → ASK → investment account → pension → home equity, direct end labels plus a legend, tooltip on hover. Light and dark themes both work.
- Keep the engine fast: Monte Carlo targets 1,000 runs in well under a second; run it in a Web Worker.

## Working style
- Add or update tests with every engine change; prefer checks computed by hand from the rule's definition.
- Small commits with clear messages. Run `npm test && npm run typecheck` before pushing.
- Shipping (the owner's standing approval, 6 Dec 2026): when a change is done, open a pull request into `main`, wait for its CI to pass, then merge it yourself; the merge deploys plan.kontoro.app. Merge `main` into the branch first, never merge with failing checks, and say in your reply what went live.
