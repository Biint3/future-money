# future-money

A net worth projection for life in Denmark: salary, pension, spending, investing (ASK and investment account), a home purchase and retirement, simulated month by month under 2026 Danish tax rules, shown in € or DKK, in today's money or nominal.

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # engine and spreadsheet-replica tests
npm run build:single   # dist/index.html, one self-contained file
```

All default values are examples. Your own inputs stay in your browser (localStorage). For personal defaults during development, create `src/defaults.local.json` with any of the input keys; it is gitignored.

Not financial advice: a planning model with simplified rules. See `docs/RATES.md` for the rules and their sources, and `docs/ROADMAP.md` for what comes next.
