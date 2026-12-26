# Home Offer Lab

Home Offer & Rent-vs-Buy Stress Tester. Compare renting versus buying over a 5–30 year horizon with full mortgage amortization, PMI that auto-terminates at 78% LTV, property taxes, homeowners insurance, HOA, maintenance, closing and selling costs, tax effects, and a rate-drop refinance stress test.

**Live Demo:** [https://clayfolks.github.io/home-offer-lab/](https://clayfolks.github.io/home-offer-lab/)

## Key Features

- **Interactive scenario controls:** sliders and typed inputs for home price, down payment %, mortgage rate, loan term (15/20/30 yr), property tax rate, HOA, homeowners insurance, maintenance %, PMI rate, buyer closing costs, selling costs, monthly rent, rent growth, home appreciation, investment return, time horizon (5–30 yrs), and marginal tax rate.
- **Rate-drop / refinance stress test:** toggle a refinance in year X at a new rate, with a refi closing cost (% of balance) and a new 15- or 30-year term. The chart marks the refinance and the summary shows the P&I change.
- **PMI auto-drop:** PMI applies below 20% down and ends automatically once the scheduled balance reaches 78% of the original price.
- **Live KPI cards:** Monthly Ownership Cost (P&I + tax + insurance + HOA + PMI + maintenance), Break-Even Year, Net Worth Advantage (buy vs. rent + invest), and Total Interest Paid.
- **Net-worth comparison chart:** canvas dual-line chart of buyer vs. renter net worth with break-even and refinance markers and hover/touch tooltips.
- **Monthly payment breakdown:** stacked bar of principal & interest, property tax, insurance, HOA, PMI, and maintenance, compared with today's rent.
- **Year-by-year amortization & equity table:** home value, balance, equity, LTV, interest, principal, monthly ownership cost, rent, and both net worths; toggle it on or off.
- **Presets:** Sterling / Northern VA, Austin, Seattle, Chicago, Raleigh, plus Rate-Drop Refinance, 20% Down (No PMI), and Short Stay stress tests. Deep-link with `?preset=<id>`.
- **Benchmarks:** PMI rates by down payment and credit tier, and effective property-tax rates for the preset metros.
- **JSON scenario export / import**, dark and light themes, saved scenario in the browser.
- **Offline-ready PWA:** installable, with a service worker and bundled JSON data so it runs standalone on GitHub Pages.

## How the Comparison Works

Both sides start with the same cash: the down payment plus buyer closing costs.

- **Renter:** invests that cash and, each month, invests whatever owning would have cost beyond rent.
- **Buyer:** builds equity (home value minus loan balance), pays selling costs at the horizon, and invests any monthly savings when owning costs less than renting.
- Investment growth is reduced by a tax-drag percentage. When itemizing is on, mortgage interest and property tax reduce the owner's cost at the chosen marginal rate.
- Property tax and maintenance scale with the appreciating home value; insurance and HOA grow with inflation.

Results are estimates for education only, not financial advice.

## Stack & Project Structure

- `web/` — Zero-build HTML5, CSS3, Canvas, and vanilla JavaScript PWA: `index.html`, `styles.css`, `calc.js` (calculation engine), `app.js`, `manifest.webmanifest`, `sw.js`, `icons/`, and a `data/` copy of the JSON files.
- `data/` — Canonical JSON: `presets.json` (metro and stress-test scenarios) and `tax_and_cost_defaults.json` (defaults plus PMI, maintenance, closing-cost, and property-tax benchmarks).
- `api/` — Zero-dependency Node.js RESTful API (`server.js`, built-in `http`) that also serves `web/`.
- `mobile/` — React Native (Expo) app sharing the same calculation engine and presets.
- `tests/` — Node built-in test runner suite for the calculation engine, REST API, data files, and PWA files.
- `scripts/` — `sync-data.mjs` copies canonical data and the calculation engine to `web/` and `mobile/`.

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status and preset count |
| GET | `/api/presets` | All presets |
| GET | `/api/presets/:id` | One preset |
| GET | `/api/defaults` | Default assumptions and cost/tax benchmarks |
| POST | `/api/simulate` | Amortization, yearly equity, net-worth series, and rent-vs-buy break-even |

```bash
curl http://localhost:3000/api/presets

curl -X POST http://localhost:3000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{"presetId":"sterling-nova","refiEnabled":true,"refiYear":5,"refiRate":5.0}'

curl -X POST "http://localhost:3000/api/simulate?series=0" \
  -H "Content-Type: application/json" \
  -d '{"homePrice":440000,"monthlyRent":1900,"downPaymentPct":20,"horizonYears":12}'
```

The response includes `scenario`, `summary` (monthly ownership cost and breakdown, break-even month/year, net-worth advantage, total interest, PMI drop month, refinance details), `amortization` (one row per year), and `series` (monthly net worth for both sides).

## Running Locally

### Web app + REST API
```bash
npm test
npm start
# Open http://localhost:3000
```

The web app also works from any static file server pointed at `web/`.

### React Native (Expo) mobile app
```bash
cd mobile
npm install
npm start
```

### Sync data after editing `data/` or `web/calc.js`
```bash
npm run sync
```

## Free vs. Pro

Home Offer Lab is free for its core features (about 25% of the features). Pro unlocks the rest with a ClayFolks license key.

- [$4.99 Home Offer Lab Pro License](https://payhip.com/b/i6dlO)
- [$24.99 ClayFolks Bundle 2 (10 New Apps)](https://payhip.com/b/SZ2GI)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** in the app and paste the license key from your Payhip download. The key is checked on your device, and Pro stays unlocked in that browser until you click **Clear / Lock**.

## License

MIT License — see [LICENSE](LICENSE) for details. Copyright (c) 2026 ClayFolks.
