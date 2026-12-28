# SPX Journal
A mobile-friendly React journal for four 0DTE SPX strategies. No broker connection or backend. Starts empty with $80,000 in configurable starting capital.

## Run locally
Open this directory in VS Code. In its terminal run:
```sh
npm install
npm run dev
```
Open the localhost URL. Use All or a strategy tab to switch charts and statistics. Log one completed position per record. Use two separate records when a strategy executes independently on two platforms. Contract count defaults to 2 for IC 2:20 and 1 for other strategies; editable.

Premium is the total dollar credit, not the per-point quote (e.g. 3.00 × 100 × 2 = 600). P/L is total gross realized dollars, negative for losses; if already net, enter zero fees. A win is positive after fees, a loss negative, and a flat trade zero. Win rate includes flat trades in the denominator. No trade = no record. Capture rate is net P/L divided by premium; profit factor sums positive net results divided by absolute negative net results (infinity if only wins). Portfolio equity is starting capital plus cumulative net P/L; individual charts are cumulative P/L, not fictitious account balances. Charts aggregate net realized results by Pacific trading date, one point per day plus starting value. Drawdown is measured on daily realized results, not intraday. No cash-flow adjustments are supported in this initial version.

Data persists in local browser storage on the same origin/browser/profile. A phone and desktop will NOT sync. Export JSON from Settings to back up or transfer; import replaces existing records after confirmation. CSV exports the selected view. Never commit personal trading data to a public repository. Clearing site data can erase records.

## Future GitHub Pages
A Vite relative base and GitHub Actions workflow are included. Create your own GitHub repository, push source files to main, then in repository Settings → Pages select GitHub Actions as the source. The workflow builds and deploys. Do not include backup exports in the repository. Deployment has not been performed. The static site code is public if hosted publicly; local records are not uploaded by this application.

## Checks
`npm test` and `npm run build`.
