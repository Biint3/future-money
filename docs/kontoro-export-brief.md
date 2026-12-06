# Brief for Kontoro: "Export for the net worth planner"

*For a session working in the Kontoro repository (`Biint3/finance-app`). Written from the planner's side
(`Biint3/future-money`); follow Kontoro's own `CLAUDE.md` and `ROADMAP.md` wherever they say more.*

## Goal

A button in Kontoro that saves a **balances snapshot**: a small JSON file with every account's balance today and
at each past month end. The owner's net worth planner (`plan.kontoro.app`, a separate app) reads it to update
its "today's balances" and its Plan vs. reality check-ins. Kontoro stays fully independent: no API, no server
change, nothing sent anywhere. The person saves the file and opens it in the planner.

## The format (the contract)

The planner's repository defines it; copy these two files into Kontoro unchanged (e.g. under `docs/planner/`):

- `docs/kontoro-snapshot.schema.json`: the JSON Schema, version 1
- `tests/fixtures/kontoro-snapshot-v1.json`: an example

Raw links: `https://raw.githubusercontent.com/Biint3/future-money/main/docs/kontoro-snapshot.schema.json` and
`…/main/tests/fixtures/kontoro-snapshot-v1.json` (until the planner's branch is merged, use the branch
`claude/eager-allen-e7a5fw` in place of `main`).

What to write, field by field:

| Field | Value |
|---|---|
| `format` | `"kontoro-snapshot"` |
| `version` | `1` |
| `exported` | now, ISO date-time in UTC |
| `asOf` | today in the person's time zone, `YYYY-MM-DD`; balances are at the end of that day so far |
| `accounts[].id` | the account's id in `user_accounts` (stable: the planner remembers each account's bucket by it) |
| `accounts[].name` | the account's name as the person sees it |
| `accounts[].group` | its account group's name (Bank, Cash, Investment, Other or the person's own) |
| `accounts[].currency` | the account's currency (ISO 4217) |
| `accounts[].balance` | balance at the end of `asOf` in the account's currency, **major units** (cents ÷ 100), loans and cards negative, exactly as the Accounts screen shows it; investment accounts at the value the app shows (live holdings included) |
| `accounts[].dkk` | the same in DKK at Kontoro's rate of that day; **write it for every account not in DKK** (the planner only converts EUR, USD and CHF itself) |
| `accounts[].kind` | `''`, `'owed'` or `'spread'` (`user_accounts.kind`) |
| `accounts[].archived` | `true` for an archived account |
| `accounts[].history` | month ends before `asOf`, oldest first, `{ date, balance, dkk }`; the same dates for every account, from the account's first activity (no point before it existed); at most the last 10 years |

Include the accounts the Net Worth screen counts, and no others (check how it treats shared accounts and groups, and do the same).

## Where in Kontoro

- **Computing the balances:** reuse what the Net Worth screen does: `app/(insights)/net-worth.tsx` with
  `utils/netWorth.ts` (`periodEnds(from, to, 'month')`, `balanceSeries(...)`, past balances from
  `utils/balancePoints.ts`) and the currency conversion it uses (`utils/fx.ts`, `utils/currency.ts`). Put the
  building of the file in a pure function, e.g. `utils/plannerExport.ts`: inputs in, the JSON object out, no React.
- **The button:** Settings › Your data (`app/settings/data.tsx`), next to Export, e.g. "Export for the net worth
  planner", with one line under it: "Your balances today and at each month end, for plan.kontoro.app. The file
  stays on your device." Save with `shareTextFile` (`utils/files.ts`), file name `kontoro-balances-YYYY-MM-DD.json`.
  Built on the device from what the app holds, so it also works in the demo (like `utils/groupExport.ts`).
- **Free or Plus:** the owner decides; Free seems natural (it is the person's own data).

## Kontoro's rules that apply (from its `CLAUDE.md`)

- Every text through `tr()` with Spanish (`node i18n/update.js es <json>`); spoken names via `a11y()`.
- A row in `docs/FEATURES.md` (what, where, Free or Plus, status); `ROADMAP.md` updated where it describes Your data.
- A unit test in Kontoro's runner (`e2e/run.js --unit`): build the snapshot from a small set of accounts,
  transactions and past balances, check it against the copied schema (required fields, types, `version` 1,
  history dates the same for every account and before `asOf`) and some balances worked out by hand.
- Check it in the demo (kontoro.app/demo/).
- No deploy from a worker; the owner merges and deploys (`npm run deploy` with its guard).

## Done when

1. The button saves a file the planner opens: in the planner, *Import a file* with it shows *Update from Kontoro*
   with every account, sensible guesses, and the past month ends offered as check-ins.
2. The unit test passes, typecheck passes, the texts are in English and Spanish, FEATURES.md has its row.
3. Nothing is sent anywhere: the file is made and saved on the device.

## Later (not in this change)

- **Connect, without a file:** a page `kontoro.app/share/planner` opened by the planner as a popup; the person
  sees what will be shared and presses Share; the page sends the same snapshot with
  `window.opener.postMessage(snapshot, 'https://plan.kontoro.app')` and closes. It must not set
  `Cross-Origin-Opener-Policy: same-origin`. The planner checks the message's origin is `https://kontoro.app`.
- **Spending:** an optional `spending` field (last 12 months' average by category group) the planner can offer as
  living costs. That would be an optional field in version 1, agreed in `docs/KONTORO.md` first.
