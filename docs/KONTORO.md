# Kontoro ↔ planner: the balances snapshot

Kontoro (kontoro.app, its own repository) keeps what you have, account by account. This planner projects where
it goes. They stay two apps on two addresses (`kontoro.app`, `plan.kontoro.app`), each usable without the other;
what links them is one file format, the **balances snapshot**, that Kontoro writes and the planner reads.

- **The format:** `docs/kontoro-snapshot.schema.json` (JSON Schema). The reference is the reader,
  `src/ui/kontoro.ts` (`parseSnapshot`): a file it refuses is wrong. Example: `tests/fixtures/kontoro-snapshot-v1.json`.
- **Versions:** `version` is 1. A change that an older reader would misread is a new version; the planner keeps
  reading every older one (as `migrate.ts` does for saved inputs). Adding an optional field is not a new version.
- **Privacy:** the file moves from one of your tabs to another on your device, never through a server of this app
  (it has none). This repository holds the format and made-up examples only, never real figures.

## What the planner does with it

Opened with *Import a file* (a `.json` whose `format` is `kontoro-snapshot`), it shows *Update from Kontoro*:

1. Each account with its balance and where it goes: Cash, ASK, Investment account, Pension, Home value, Things you
   own, Loan or Leave out. The first time, a guess from its name, group and kind (`guessBucket`: kind `asset` → Home
   value when its `asset.type` is `home`, else Things you own; kind `loan` → Loan; "ASK" → ASK, "PFA"/"pension" →
   Pension, "realkredit"/"loan" → Loan, the Investment group → Investment account, a card → Cash, archived, "owed" and
   "spread" accounts → Leave out); after that, the person's choice, remembered on the device by account id.
   *ASK + investment account* splits one broker account that holds both (Saxo, Nordnet): the person enters today's
   amount in ASK (at first the plan's ASK balance, at most the account's), the rest goes to the investment account.
   The share in ASK is remembered by account id, and earlier balances are split in the same proportion.
2. Amounts in DKK: Kontoro's `dkk` value when given, else the plan's exchange rates for EUR, USD and CHF; an
   account in another currency without `dkk` is left out, and said so.
3. *Update my balances* puts Cash, ASK, Investment account and Pension into the form (the baseline's, shared by every
   scenario; a bucket adding up below zero counts as 0) and records a check-in on `asOf`. Home value and loans
   only go into check-ins: from Kontoro when an account goes there, else from the home cards. **Things you own**: each
   account there becomes one thing in the plan (under Savings & investing), its id Kontoro's account id, its value in
   DKK and its rule from `asset` (an unknown type reads as other, an unknown rule as fixed), the amounts converted at
   `dkk / balance` (else the plan's rates). A thing from an earlier file with the id of an account in this one is
   replaced (or dropped, when that account now goes elsewhere); things made by hand stay. Check-ins take the things'
   total from Kontoro when an account goes there, else from the plan's things.
4. With `history`, each earlier date becomes a check-in too (Plan vs. reality), an account counting with its
   latest point on or before that date. A check-in already on one of those dates is replaced. Undo undoes it all.

## What Kontoro writes

See the schema. In short: `format`, `version`, `exported`, `asOf` (the day whose end-of-day balances these are),
and `accounts` (`id`, `name`, `group`, `currency`, `balance` in major units with loans and cards negative,
`dkk` recommended for every account not in DKK, `kind` ('', 'owed', 'spread', 'asset', 'loan'), `archived`, optional
`history`, and on an `asset` account an optional `asset` object: `type`, `rule` (fixed, declining, straight, growing),
`perYear`, `floor`, `until`, `residual`, `bought` (example: `tests/fixtures/kontoro-snapshot-assets.json`). Added in
version 1, as optional fields. History: month ends,
the same dates for every account, from each account's first activity (an account that did not exist yet has no
point then). The brief for Kontoro's side is `docs/kontoro-export-brief.md`.

## Next steps (not built)

- **Connect button** (step 3): on `plan.kontoro.app` only, the planner opens `kontoro.app/share/planner` in a
  popup; signed in, the person sees what will be shared and presses Share; Kontoro sends the snapshot to
  `window.opener` with `postMessage(snapshot, 'https://plan.kontoro.app')`, and the planner accepts messages only
  from `https://kontoro.app`. No API opened, no cookie or token shared, consent each time. Kontoro's page must not
  set `Cross-Origin-Opener-Policy: same-origin` (it would cut `window.opener`).
- **Spending** (later): Kontoro adds the last 12 months' average spending by category group; the planner offers
  it as a suggested living cost.
