**Live demo:** https://clearline-mu.vercel.app

# Clearline

**News and trade with guardrails, in one place.**

Traders lose money mostly because they break their own rules, not because their strategy is bad. Clearline records your trades, checks each one against rules you set in advance, and shows where your discipline slips. It also puts market news next to your trading, so you can see how each entry lines up with the headlines and scheduled releases around it.

The home screen answers one question: **am I clear to trade today, or should I stop?**

**Live demo:** https://clearline-mu.vercel.app

> Clearline is for educational and informational purposes only. It is not financial advice and not a recommendation to buy or sell. It gives no buy or sell signals and does not place trades.

---

## Who it is for

Retail forex, gold and futures traders who already have a strategy but are inconsistent. They keep a spreadsheet or no journal at all, and give up on journals because manual entry is tedious.

The core job: *"Tell me honestly whether I followed my own rules, and what it cost me when I didn't."*

## Features

- **Dashboard** – status banner (clear to trade, news window, or stop for today), loss and trade-count meters, stat cards (today's result, win rate, profit factor, discipline score), equity curve, breakdowns by symbol, weekday, setup and emotion, and recent trades.
- **Trades** – a filterable, sortable table with pagination. Add trades by hand, with quick add, or by CSV import. Edit, clone, close open trades, and soft-delete.
- **Journal** – review one trade at a time: rule check, "did you follow your plan?" switch, setup and emotion tags, and auto-saving notes.
- **Rules (guardrails)** – set limits and every trade is checked against them. Rule changes are versioned, so a past trade is judged by the rules that were active when it opened.
- **News** – a headlines feed tagged by currency and direction (Hawkish, Dovish, Risk-on and so on), a currency sentiment board, an economic calendar, and a view of how your trades performed around news.
- **Trading console** – paper and broker modes with position limits and a kill switch.
- **Accounts** – email and password sign-in through Supabase.

### The rules engine

| Rule | Broken when |
|---|---|
| Max risk per trade | a trade risks more than the limit |
| Max daily loss | the day's total loss reaches the limit |
| Max trades per day | one more trade is opened than allowed |
| Allowed sessions | a trade opens outside the time window |
| Require stop loss | a trade has no stop loss |
| Cool-down after a loss | a trade opens within the window after a loss |
| News mode (Avoid or Ignore) | a trade opens close to a scheduled high-impact release |

Defaults for new users: 1% risk per trade, 3% daily loss, 3 trades per day. Rules only warn and record. They never block orders.

### Product principles

1. One question per screen.
2. Plain words: "You broke your max risk rule", not "Risk parameter violation."
3. Never shame. Rule breaks are shown as information, with the cost in money.
4. Every empty screen has one next action.
5. No signals, no advice.

---

## Current status

This is an early version. Here is what is real and what is still a placeholder.

| Area | Status |
|---|---|
| Headlines | Real, from the Finnhub news API, refreshed about every minute |
| Headline tags and sentiment | Keyword rules. The FinBERT scoring service in `scoring-service/` is not deployed yet |
| Economic calendar | Manually curated in `data/calendar.json` (not a live feed) |
| Accounts | Supabase auth |
| Saving trades to the database | Work in progress. Trades currently persist in the browser |
| Background worker (`worker/`) | Helper code only. Not deployed |
| Reviews, billing, playbooks, backtests | Not in this release |

## Tech stack

- Next.js (App Router) and TypeScript
- Supabase (auth and Postgres with Row Level Security)
- Finnhub (market news)
- Vitest (tests)
- Deployed on Vercel

---

## Project structure

```
app/                 Pages and API routes (news, trades, rules, trading, ...)
app/api/news         Fetches and tags real headlines
app/api/calendar     Serves the curated economic calendar
components/          Shared UI
lib/                 Store, types, sentiment and metrics logic
data/                Calendar file and sample data
supabase/migrations/ Database schema and policies
worker/              Tagging and scoring helpers (not deployed)
scoring-service/     FinBERT scoring service (not deployed)
```

---

## How the numbers are calculated

Every formula has an automated test. Break-even trades count as neither wins nor losses, and division by zero returns an empty value, never an error.

- **Win rate** = winning trades ÷ total trades
- **R multiple** = profit or loss ÷ amount risked
- **Expectancy (R)** = (win rate × average winning R) − (loss rate × average losing R)
- **Profit factor** = total profit ÷ total loss
- **Max drawdown** = largest drop from an equity-curve peak to the next low
- **Discipline score** = trades with no broken rules ÷ total trades in the period

Under 20 trades, the app shows "Based on a small sample."

## Security and privacy

- Row Level Security is on for every user table, so a user can only read and write their own rows.
- All times are stored in UTC and shown in the user's time zone.
- No passwords are stored. Broker access uses tokens, which are encrypted.
- Trading data is sensitive. Secrets are kept out of the repository.

## Roadmap

- Save trades, tags and settings to Supabase per user
- CSV and statement-paste import with duplicate detection by broker ticket
- Deploy the FinBERT scoring service for model-based sentiment
- Replace the manually curated calendar with a licensed data feed
- Broker auto-sync for MT4 and MT5 through a licensed bridge
- Weekly reviews, then playbooks and backtests
- Check data-provider licences before commercial use

## Data and licences

News comes from Finnhub. Free API plans are typically for personal use, so review the provider's terms before using the data in a commercial product. Only the headline, source, link and time are stored. If you use FinBERT (ProsusAI/finbert) for scoring, check the model licence before launch.

## License

Copyright (c) 2026 Aditya. All rights reserved.

This repository is shared for viewing and portfolio purposes only. You may not copy, modify, distribute or use this code without written permission.

## Disclaimer

Clearline describes how headlines read and checks trades against rules you set. It does not forecast markets and does not give financial advice.

## Troubleshooting

- **News page shows 0 headlines:** check that NEWS_PROVIDER_KEY is set in the Vercel environment variables, then redeploy. Test the feed by opening /api/news on the deployed site.
- **Trades or rules not saving:** confirm NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set and that your Supabase row level security policies allow access.
- **Changes to environment variables have no effect:** Vercel only applies them after a new deployment.
