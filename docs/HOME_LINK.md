# Home link: a home sent from the apartment analyzer

The apartment analyzer (apartments.kontoro.app, repository `Biint3/apartment-analyzer`) compares flats
from their sales prospectuses. Its "Add to my plan" button opens this app with the flat as a new home:

    https://plan.kontoro.app/#home=<data>

`<data>` is the base64url (RFC 4648 §5, padding optional) of UTF-8 JSON:

```json
{ "v": 1, "from": "apartment-analyzer", "rent": 12500,
  "home": { "name": "Prøvevej 12", "price": 3100000, "downPct": 0.135, "...": "..." } }
```

- `v`: format version, now 1. A newer version is refused with a message ("from a newer version"); a change that
  old readers would misread is a new version, and old versions keep reading.
- `home`: any fields of `Home` (`src/engine/types.ts`), in engine units: DKK, today's money, rates as decimals,
  dates ISO. They go through `sanitizeHome`: unknown keys are dropped, invalid values fall back to a new home's,
  and fields not sent are a new home's. `id` and `ownedNow` are ignored (a link is a purchase); a purchase date
  before today moves to a new home's; a sale on or before the purchase turns the sale off.
- `rent`: optional, the monthly rent of a similar flat that the sender compared with. Only mentioned in the
  message: the plan's rent under Housing is the household's and stays as it is.
- `from`: optional, who sent it, for the message.

The home is added to the plan shown (baseline or scenario) with Undo; the hash is then cleared, so a reload
does not add it again. The data stays in the address: it is never sent to a server (a fragment is not part of
the request). Reader: `src/ui/homeLink.ts` (pure, `tests/homelink.test.ts`); wiring: `takeHomeLink` in `main.ts`.

How the analyzer fills it (its `js/planlink.js`): price; down payment as `downPct`; the realkredit share up to
its loan-to-value limit and the rest as the bank loan; its loan choice (F3/F5 variable with `rateLater` = the
rate plus its rate shock, fixed, or a bank prioritetslån as a yearly variable loan without bidrag) with term,
interest-only years and bidrag; the prospectus's ejerudgift less its property taxes as `ownerCosts`, heating
and water as `utilities`, repairs as `maintenance`; ejendomsværdiskat and grundskyld from the prospectus as
`evsYear` and `grundYear`; lawyer, loan fees and other cash costs as `otherClosing`; its selling costs as
`sellCostPct`; its long-run price growth as `appreciation`; and a sale after the years it analyses.
