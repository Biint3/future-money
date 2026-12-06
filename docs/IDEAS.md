# Ideas

Everything not built yet, in one place: what the app leaves out today (also listed in the Rules used tab), loose ends of
finished work, and new ideas. `docs/ROADMAP.md` keeps what was built and when; an item moves there once it is done.
Sizes are rough: **S** an afternoon, **M** a day or two, **L** more. Written 6 December 2026.

Figures here are reminders, from secondary sources or memory: **[UNVERIFIED]** until checked against an official
source and written into `docs/RATES.md` when the idea is built.

## Couples and family

- **Separation and a partner's death** (L). Survivor's pensions differ by country: Denmark (the pension scheme's
  ægtefællepension or børnepension, if the scheme has one, and the folkepension paid as a single person), Spain
  (pensión de viudedad, 52% of the deceased's base, 70% with low income and dependants), Switzerland (AHV widow's and
  widower's pension, BVG survivor's pension 60%), US (survivor's Social Security up to 100% of the deceased's benefit).
  A plan-level event "the partner leaves on a date" could reuse the living-together model in reverse: assets split
  half each, costs and income back to yours alone.
- **Folkepension couple test** (M). The pensionstillæg for a couple (4.467 kr each a month in 2026) is reduced against
  the couple's joint income above a limit; today it is an input the user enters. Computing it needs the income limits and the
  reduction rate for couples [UNVERIFIED], and the partner's income in the same year.
- **Switzerland: the AHV 150% cap for a married couple** (S). Two AHV pensions together are capped at 150% of the
  maximum single pension (3.780 CHF a month in 2026). Today entered by the user.
- **Spain: complemento a mínimos with a dependent spouse** (M). The minimum pension is higher (17.592,40 € a year in
  2026, from the couples research) when the spouse depends on you; it is income-tested.
- **Spain: mínimo por descendientes** (S). 2.400 € for the first child, 2.700 € the second, 4.000 € the third,
  4.500 € each after, +2.800 € under 3 (art. 58 LIRPF) [UNVERIFIED]; split half each between parents filing separately. Not in the income tax yet.
- **Switzerland: child tariffs and deductions** (M). Zürich's Elterntarif (the married tariff for single parents),
  the child deduction (federal about 6.800 CHF, Zürich about 9.300 CHF) and the federal tax reduction per child
  [UNVERIFIED].
- **Switzerland: separate taxation of spouses from 1 January 2032** (M). Law accepted on 8 March 2026: each spouse files
  alone on one tariff. From 2032 the couple hook should switch to two individual returns.
- **United States: head of household and spousal Social Security** (M). Head of household brackets for a single
  parent; a spouse with a low record gets up to 50% of the other's benefit. Also the senior deduction 2025–2028
  (6.000 $ each over 65, phased out above 75.000 $ / 150.000 $ joint) [UNVERIFIED].
- **Denmark: underskud transfer between spouses** (S). Negative taxable income of one spouse reduces the other's
  (PSL § 13); not modelled, as it rarely applies outside a year with a big loss.
- **The partner's own pension types** (M). Today the partner's pension is one pot: no aldersopsparing, livrente or
  § 53 A split as for yours. Their pension rates move with their job changes.
- **Ownership other than half each** (M). In Catalonia couples usually have separación de bienes, in Denmark and
  elsewhere a home can be owned in other shares. An input "your share of what you own" per home and for savings would
  change how income and gains are split.
- **A partner who lives or works in another country** (L). Today the household lives where you do; the partner's
  steps have no country of their own.
- **Moving a partner's break or job change on the chart** (S). Their events show on the timeline and explain
  themselves, but cannot be dragged yet (yours can).

## Denmark

- **Finanslov 2027 and later** (S each, once law): the negative capital income limit at 150.000 / 300.000 kr from 2028,
  the aktieindkomst threshold change, the 2027–2029 ASK caps (pending legislation today, said so in the app).
  A new `rates-2027.ts` before 1 January 2027.
- **Senior employment deduction** (seniorfradrag) for those within a few years of folkepension age (S).
- **Freezes on property tax increases** from the 2024 reform (the skatterabat on ejendomsværdiskat and grundskyld) (M).
- **A let home's taxable gain**: the 10.000 kr yearly allowance and improvements (M).
- **Pension payout age linked to the folkepension age** (S): today an input.

## Spain

- **Regional credits** (deducciones autonómicas) and Madrid's own mínimos for 2025/26 (M). Some Madrid figures could
  not be confirmed against the official text: recheck them.
- **Minimum pension top-ups and early retirement** (M): jubilación anticipada with its reductions per quarter.
- **New-builds' IVA** instead of ITP (S).

## Switzerland

- **Zürich tariffs from the official table** (S): some bounds come from secondary tables (marked unverified).
- **Pillar 3a** (M): deductible up to about 7.258 CHF a year (with a pension fund) [UNVERIFIED], taxed apart on payout.
- **Lump-sum pension tax** (Kapitalbezug) at a reduced separate rate (M).
- **Dividends as income** and the partial taxation of qualifying holdings (M).
- **The 2029 first-time buyer interest deduction** (5.000 CHF, 10.000 CHF for couples, falling over 10 years) (S).
- **More cantons** (L): Zug, Geneva, Vaud, Bern.

## United States

- **Itemized deductions** (mortgage interest, SALT up to its cap) against the standard deduction (M).
- **401(k) limits, early-withdrawal penalties, RMDs and Roth income limits** (M).
- **State tax tables** for a few states instead of a flat rate (L).
- **The married-filing-jointly gains bands** (0/15/20%): recheck against Rev. Proc. 2025-32 (marked unverified).

## Between countries

- **Other treaties** than Denmark–Spain (L): who taxes a pension paid across a border, credits.
- **More countries** (L each): Sweden and Norway first (closest to the Danish rules), then Germany and the Netherlands.

## The app

- **What an edit changed, in more places** (S): the strip at the top now shows each figure's change after an edit;
  the same chips could sit on the main key figures while they are on screen, with a way to compare with any earlier
  version of the plan (the undo history already has them).
- **PDF summary** (M): one page with the key figures, the net worth chart and the assumptions.
- **Installable app with offline use** (PWA) (M).
- **Linked scenarios** (L): a scenario built on another that keeps following it (design notes in `docs/ROADMAP.md`).
- **Kontoro** (`docs/KONTORO.md`): Kontoro's export button, then a Connect popup on plan.kontoro.app, then spending as a
  suggested living cost.
- **Insights**: moving money from the free account to ASK, with the tax it saves over your life (M).
- **Target net worth** (S): the chance of reaching an amount by an age (needs one more input).
- **Inputs in other languages** (L): Danish and Spanish labels, with the same terms glossed.

## Project

- **A LICENSE** (S): the owner's choice, MIT for the widest reuse or AGPL-3.0 so hosted copies share their changes
  (`docs/PUBLIC.md` §3).
- **Yearly rates process** (S each year): a new `rates-YYYY.ts` per country each autumn, with `docs/RATES.md` sources
  and the recheck dates in `docs/ASSUMPTIONS.md`.
