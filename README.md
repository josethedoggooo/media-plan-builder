# Media Plan Builder

Plans a digital ad campaign across Meta, Google Search, YouTube, TikTok, LinkedIn, display and other channels.

Add a line for each channel with its dates, budget and the prices you expect. You get:

- **a forecast** per line: impressions, clicks, leads or sales, and the cost of each
- **spend by week**, which always adds up to the budget
- **campaign names and tracked links** (UTM) in one consistent format
- **checks** for overspending, missing numbers, dates outside the plan and duplicate names
- **a spreadsheet (CSV)** or a PDF to share

Everything stays in your browser. There is no account, no server and no tracking.

## Use it

Open **https://josethedoggooo.github.io/media-plan-builder/**

To run your own copy, download this repository (Code → Download ZIP), unzip it and open `index.html`. There is nothing to install.

It can also open a file saved from [Campaign Brief Builder](https://github.com/josethedoggooo/campaign-brief-builder), which fills in the client, budget, dates and channels.

## How the numbers work

| Number | Formula |
|---|---|
| Impressions (priced by CPM) | budget ÷ CPM × 1,000 |
| Clicks (priced by CPM) | impressions × click rate |
| Clicks (priced by CPC) | budget ÷ CPC |
| Leads or sales | clicks × share of clicks that convert |
| Daily budget | budget ÷ days, rounded down to the cent |

There are no built-in benchmarks. A forecast is only as good as the prices and rates you enter, so use your own past results where you can. Spend is spread evenly over each line's dates.

It does not connect to ad platforms or create campaigns, and it does not know their minimum budgets.

## Change it

- `plan.js` holds the maths, the checks and the exports. Channels and their UTM values are in `CHANNELS`.
- `index.html` is the page and `style.css` is the look.

Run the tests with Node 20 or later:

    node --test

## Contribute

Issues and pull requests are welcome, especially new channels and export formats.

## Licence

MIT. Made by [MADE/WIT](https://made-wit.com).
