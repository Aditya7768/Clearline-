# PRD: Trading Discipline Platform (Foundation MVP)

Version 0.2 · Status: Draft · Source: Trading Discipline Platform Full Build Spec

## 1. Summary

Traders lose money mostly because they break their own rules, not because their strategy is bad. This product records a trader's trades (by any entry method), checks each one against rules the trader set in advance, and shows where discipline slips. The home screen answers one question: **am I clear to trade today, or should I stop?**

This PRD covers the **Foundation MVP**: the full app structure (navigation, pages, database, folders) plus features that genuinely work end to end. Trade entry covers every method (manual, quick add, CSV, statement paste, broker sync), and the news layer is fully live: real-time calendar, headlines and sentiment with a full explainer. Playbooks, backtests, historical outcomes and billing stay out of this release, and reviews are a placeholder.

The product gives no buy or sell signals and does not place trades.

## 2. Goals and non-goals

### Goals

1. Ship a clean, navigable app with every top-level area present, so later features have a home.
2. Make one complete loop work: **log trades → check against rules → see status and numbers**.
3. Deliver live news, calendar and sentiment context that explains trader behaviour, with every score traceable.
4. Get the database, security (row-level security) and folder structure right the first time.
5. Make the formulas correct and tested, because wrong numbers destroy trust.

### Non-goals for this release

- Stripe billing and plan gating
- Playbooks, backtests and historical outcomes (spec sections 13 and 15)
- AI-written summaries, automatic order placement
- Native mobile apps (responsive web only)

## 3. Target user

Retail forex, gold and futures traders who already have a strategy but are inconsistent. They keep a spreadsheet or no journal at all, and quit journals because manual entry is tedious.

**Core job to be done:** "Tell me honestly whether I followed my own rules, and what it cost me when I didn't."

## 4. Scope at a glance

- **Working**: fully functional with real data.
- **Structure only**: page, route, sidebar item and empty state exist; no real logic.
- **Out**: not built.

| Area | Level | Notes |
|---|---|---|
| Sign up, login, logout | Working | Email and password; Google optional |
| Onboarding wizard | Working | 3 steps, skippable |
| App shell (sidebar, top bar, mobile tabs) | Working | Design system components built once |
| Trade entry (manual, quick add, CSV, statement paste, broker sync) | Working | One shared validator, dedupe and rules check for every method |
| Trades table | Working | Filters, sorting, pagination |
| Add trade by hand | Working | Full form, quick add, close, clone, edit |
| Journal (one trade) | Working | Notes, setup tag, emotion tag, followed-plan switch; screenshots optional |
| Rules page and rules check | Working | Six core rules plus News mode, history saved |
| Dashboard | Working | Status banner, news strip, stat cards, equity curve, recent trades |
| Breakdowns (symbol, weekday, setup, emotion) | Working (basic) | One chart per tab |
| News, calendar, sentiment | Working | Real time; see section 6.9 |
| Reviews | Structure only | List page with empty state; no report generation |
| Settings | Working (basic) | Profile, tags, broker connections; Billing is a placeholder |
| Billing, plans | Out | Everyone is on one free plan |
| Playbooks, backtests, historical outcomes | Out | |

**News layer:** economic calendar, live headlines, currency sentiment board, sentiment explainer and News mode on the Rules page are all **Working** and real time. See section 6.9.

## 5. Product principles

1. **One question per screen.** The dashboard answers "can I trade today?" first.
2. **Plain words.** "You broke your max risk rule", not "Risk parameter violation."
3. **Never shame.** Show rule breaks as information, with the cost in money.
4. **Every empty screen has one next action.**
5. **No signals, no advice.** No buy or sell suggestions anywhere. A visible disclaimer sits in the footer.

## 6. Functional requirements

Priority key: **P0** must ship, **P1** should ship, **P2** nice to have.

### 6.1 Authentication and onboarding

| ID | Requirement | Priority |
|---|---|---|
| AUTH-1 | Sign up and log in with email and password (Supabase Auth). | P0 |
| AUTH-2 | Log out; protected routes redirect to login. | P0 |
| AUTH-3 | Google sign-in. | P2 |
| ONB-1 | Three-step wizard with progress bar and "Skip for now": (1) currency and account size, (2) starting rules with defaults, (3) add trades (any method) or skip. | P0 |
| ONB-2 | Default rules: 1% risk per trade, 3% daily loss, 3 trades per day. | P0 |
| ONB-3 | A user who skips everything sees an empty dashboard with one button: "Add your first trade." | P0 |

**Acceptance:** a new user reaches a useful screen in under five minutes, and a profile row exists with currency, account size and time zone.

### 6.2 App shell and design system

| ID | Requirement | Priority |
|---|---|---|
| SHELL-1 | Fixed 240px sidebar with: Dashboard, Trades, Journal, Rules, News, Reviews, Settings. Active item highlighted. | P0 |
| SHELL-2 | Top bar with page title, date range picker, "Add trade" button, profile menu. | P0 |
| SHELL-3 | Under 768px the sidebar becomes a bottom tab bar; tap targets are at least 44px. | P1 |
| SHELL-4 | Reusable components: Button (4 variants), Card, Stat card, Badge, Data table, form inputs, Modal and slide-over, Tabs, Toast, Chart wrapper, Empty state. | P0 |
| SHELL-5 | Design tokens defined once: background, surface, text, positive (green), negative (red), accent, border. Tabular digits for numbers. | P0 |
| SHELL-6 | Dark mode. | P2 |

The Journal item opens the most recent trade, or an empty state if there are none.

### 6.3 Trade entry (all methods)

Every method below feeds one shared pipeline: validate, deduplicate, save in UTC, then run the rules check in open-time order. Each trade stores how it was added (entry_method) so the journal and analytics can show it.

| Method | What the user does | Priority |
|---|---|---|
| Manual full form | Enters symbol, direction, open and close time, entry, exit, stop loss, take profit, lots, fees, result, tags and notes | P0 |
| Quick add | One-line form (symbol, direction, lots, entry, stop) to log an open trade in seconds | P0 |
| Close an open trade | Opens a logged open trade and adds exit, close time and result | P0 |
| Edit and correct | Any field can be edited after saving; the rules check re-runs | P0 |
| Clone or repeat | Copies an earlier trade as a starting point | P1 |
| CSV or Excel import | Uploads an export from MT4, MT5 or another platform (details below) | P0 |
| Statement paste | Pastes the text or HTML of an MT4/MT5 account statement; the app parses the trade rows and shows a preview | P1 |
| Broker auto-sync | Connects an MT4/MT5 account through a licensed bridge such as MetaApi using a token, never a password; new trades appear within minutes | P1 |
| Screenshot to trade | Uploads a screenshot of a position; the app extracts the fields and shows them for confirmation before saving | P2 |

**Shared rules for all methods:** required fields are validated the same way; duplicates are matched on broker ticket (or on symbol, direction, open time and lots when no ticket exists); nothing is saved from an automated method (statement paste, screenshot) until the user confirms the preview; every save shows the rules-check outcome; every trade can be edited or soft-deleted afterwards.

**Broker sync requirements:** connection status and last sync time on the Settings page; initial history backfill; incremental sync of new and closed trades; reconnect with growing delays after a failure; disconnect removes the token. Credentials are encrypted and passwords are never stored.

**CSV details:**

CSV import is a four-step modal. Nothing is saved until the review step is confirmed.

| ID | Requirement | Priority |
|---|---|---|
| IMP-1 | Drag-and-drop CSV upload with a downloadable sample file and short MT4/MT5 export instructions. | P0 |
| IMP-2 | Preview the first 10 rows; auto-guess column mapping from header names; user can fix it. Fields: symbol, open time, close time, type, lots, entry, exit, profit (stop loss optional). | P0 |
| IMP-3 | Time zone selector; all times stored in UTC and shown in the user's zone. | P0 |
| IMP-4 | Skip duplicates by broker ticket number. | P0 |
| IMP-5 | Review step shows counts: to add, duplicates skipped, rows with problems; problem rows downloadable as CSV. | P0 |
| IMP-6 | After import, run the rules check on all new trades in open-time order. | P0 |
| IMP-7 | Import history log (source, row count, skipped count, date). | P1 |

**Edge cases:** different decimal formats, still-open trades (no close time), partial closes (separate rows), missing stop loss.

**Acceptance:** importing a 100-row sample CSV produces the correct trade count, skips a re-upload of the same file entirely, and the problem-row download contains exactly the unreadable rows.

### 6.4 Trades table and manual entry

| ID | Requirement | Priority |
|---|---|---|
| TRD-1 | Table, newest first. Columns: date, symbol, direction, lots, risk %, result, R multiple, setup, emotion, rule badge. | P0 |
| TRD-2 | Sortable headers; pagination at 25 rows with page-size selector. | P0 |
| TRD-3 | Filters: date range, symbol, direction, rule status (all, within rules, broke rules), setup, emotion. | P0 |
| TRD-4 | Summary strip for the filtered set: count, total result, win rate. | P1 |
| TRD-5 | Add trade by hand in a slide-over; rules check runs on save and the outcome shows in a toast. | P0 |
| TRD-6 | Delete with confirmation; soft delete (deleted_at), restorable for 30 days. | P1 |
| TRD-7 | Empty, loading (grey placeholder blocks) and error-with-retry states. | P0 |
| TRD-8 | Column picker, bulk tag and bulk delete. | P2 |

Clicking a row opens the journal page for that trade.

### 6.5 Journal (one trade)

| ID | Requirement | Priority |
|---|---|---|
| JRN-1 | Header: symbol, direction, date, result, R multiple. Read-only facts table: entry, exit, stop loss, lots, risk %, duration. | P0 |
| JRN-2 | Rule check card: green "Within rules" or a red badge per broken rule with a one-line explanation. | P0 |
| JRN-3 | "Did you follow your plan?" switch. | P0 |
| JRN-4 | Setup tag selector (choose or create) and emotion tag selector (calm, rushed, revenge, fearful, overconfident, or custom). | P0 |
| JRN-5 | Notes box with auto-save and a "Saved" indicator; unsaved notes save on leaving the page. | P0 |
| JRN-6 | Previous trade and Next trade buttons. | P1 |
| JRN-7 | Before and after screenshot upload (Supabase Storage), resized on upload, with retry on failure. | P1 |

### 6.6 Rules engine

The core of the product. The user writes rules once; every trade is checked against them.

| Rule | Input | Broken when |
|---|---|---|
| Max risk per trade | percent | a trade risks more than the limit |
| Max daily loss | percent | the day's total loss reaches the limit |
| Max trades per day | whole number | one more trade is opened than allowed |
| Allowed sessions | start and end time | a trade opens outside the window |
| Require stop loss | switch | a trade has no stop loss |
| Cool-down after a loss | minutes | a trade opens within the window after a loss |

| ID | Requirement | Priority |
|---|---|---|
| RUL-1 | Rules page: one card per rule with name, one-sentence explanation, on/off switch and limit input. | P0 |
| RUL-2 | Preview line under each input in money, for example "1% of your account is 100." | P1 |
| RUL-3 | Validation: error under the field if blank, negative or above a sensible maximum. | P0 |
| RUL-4 | "Save rules" enabled only after a change; saving shows: "New rules apply to trades from now on. Past trades keep the rules that were active then." | P0 |
| RUL-5 | Rules history: each save creates a new version with an active_from date; a trade is judged by the version active when it opened. | P0 |
| RUL-6 | Evaluation function takes one trade plus the day's earlier trades and the active rules, and returns a list of broken rules. Trades are processed in open-time order. | P0 |
| RUL-7 | Result stored on the trade as broke_rules. | P0 |
| RUL-8 | Daily status function returns **Clear to trade** or **Stop trading for today** with the triggering rule named. | P0 |
| RUL-9 | Version 1 only warns and records. It never blocks orders. | P0 |
| RUL-10 | News mode setting (Avoid or Ignore, default Ignore); see section 6.9. | P0 |

**Acceptance:** a unit-tested sample set includes at least one trade that breaks each rule, and each shows the right badge in the trades table and journal.

### 6.7 Dashboard

Layout, top to bottom:

1. **News strip:** next high-impact event with a live countdown.
2. **Status banner** (green, amber during a news window, or red) with the reason, plus meters: loss used, trades used (for example 2 of 3), risk of last trade.
3. **Four stat cards:** today's result, win rate, profit factor, discipline score (period).
4. **Equity curve** (money or R toggle) beside a **Rules today** card (tick or cross per rule).
5. **Breakdown card** with tabs: symbol, weekday, setup, emotion. Horizontal bar chart and table.
6. **Recent trades:** last 10 with rule badge and a "View all trades" link.

| ID | Requirement | Priority |
|---|---|---|
| DSH-1 | Status banner and meters as above. | P0 |
| DSH-2 | Stat cards with the shared date range (today, 7 days, 30 days, all time, custom). | P0 |
| DSH-3 | Equity curve with hover values. | P0 |
| DSH-4 | Breakdown tabs; clicking a bar filters the Trades page. | P1 |
| DSH-5 | Empty state: "Add your first trade" with entry options. | P0 |
| DSH-6 | Under 20 trades, show "Based on a small sample." | P0 |
| DSH-7 | Each chart has a text summary or table below for accessibility. | P1 |
| DSH-8 | Change versus previous period on stat cards. | P2 |

### 6.8 Structure-only areas

| Area | What exists in this release |
|---|---|
| Reviews | Sidebar item, route, list page with the empty state: "Your first weekly review will appear here after a week of trades." No generation job. |
| Settings: Billing | Tab with "Billing is coming soon." Single free plan, no limits. |
| Settings: Connections | Working: manage broker connections: connect with a token, see sync status and last sync time, disconnect. |
| Settings: Profile and Tags | Working: edit name, currency, time zone, account size; add, rename and delete setup and emotion tags. |
| Settings: Data | Export all data as CSV (P1); delete account (P1). |

### 6.9 News, calendar and sentiment (real time)

All news data is live: headlines, calendar events and sentiment scores update on screen without a page refresh. Sentiment describes how a headline is worded. It is context, never a forecast and never a buy or sell signal.

**Real-time targets**

| Measure | Target |
|---|---|
| Headline published by provider to visible in app | under 5 seconds |
| New headline to scored (tone and direction tag) | under 2 seconds |
| Currency sentiment snapshots | recalculated on every new headline or event, and at least every 30 seconds |
| Calendar actual value after a release | under 5 seconds from provider publication |
| Event countdown | updates every second |
| Staleness | after 60 seconds without an update, show "Data may be out of date" with the last update time |

These targets depend on the provider. A provider with push delivery (WebSocket or streaming) and a commercial licence is a launch requirement; delayed or free-tier feeds cannot meet them. Forex Factory has no official API and must not be scraped for a commercial product.

**Pipeline**

1. A server worker holds a push connection to the headline and calendar providers. Without push it polls every 5 seconds, and every second in the minutes around a scheduled high-impact release.
2. New items are deduplicated by source and external id, stored in UTC, and tagged with the currencies they mention from a keyword dictionary.
3. The scoring service (FastAPI running FinBERT, model version pinned) returns positive, negative and neutral probabilities for each headline.
4. A direction tag (hawkish, dovish, beat, miss, risk-on, risk-off) is added from a keyword dictionary and recorded as keyword-based.
5. The snapshot job recalculates each currency score for the 15-minute, 1-hour, 4-hour and 24-hour windows and saves every contribution row.
6. Supabase Realtime pushes the new rows to open browsers, so the news strip, headlines feed, sentiment board and status banner update live.
7. New trades are linked to the news active when they opened.

If a provider drops, the app keeps the last good data, reconnects with growing delays and shows the out-of-date notice. It never shows an empty calendar without an explanation.

**Requirements**

| ID | Requirement | Priority |
|---|---|---|
| NEWS-1 | Calendar page: week selector; currency and impact filters; columns time (user zone), currency, impact (dot plus word), event, actual, forecast, previous. Actuals appear live, colored with the words Better or Worse than forecast, using a direction flag per event type (higher unemployment is worse). | P0 |
| NEWS-2 | Dashboard news strip: next high-impact event with a live countdown. During a news window the status banner turns amber: "News window: your rules say no new trades until 14:45." | P0 |
| NEWS-3 | Live headlines feed: time, source, headline linking to the original, currency chips, tone chip (positive, negative, neutral, or unclear below 0.6 confidence). Filters by currency and tone. New items appear without refresh. Disclaimer: tone is not a forecast. | P0 |
| NEWS-4 | Provider adapter so calendar and headline providers can be swapped; every row records its provider. Headlines store title, source, link and time only, never full articles. | P0 |
| NEWS-5 | News mode setting on the Rules page: **Avoid** (flags trades opened inside a buffer around high-impact events and adds "Traded near news" to broke_rules) or **Ignore** (default). Each trade stores the mode active at the time. | P0 |
| NEWS-6 | Sentiment board: heat strip for the eight major currencies and gold, red to green, with score and headline count, window switch (15 minutes, 1 hour, 4 hours, 24 hours), updating live. | P0 |
| NEWS-7 | Pair score = base currency score minus quote currency score. | P0 |
| NEWS-8 | Event surprise = (actual minus forecast) divided by the typical surprise size for that event, adjusted by the direction flag. | P1 |
| NEWS-9 | Sentiment Explainer: click any score to open the headlines and events behind it, a why summary from fixed templates (no free-text AI), a contributions chart and table with a per-row calculation, the formula filled in with real numbers, the events used, 24-hour score history and an evidence-strength panel (headline count, agreement, average age, share with direction tags). | P0 |
| NEWS-10 | Reproduce this score button; CSV and JSON export of any snapshot; formula_version and model_version saved with every snapshot. | P1 |
| NEWS-11 | Journal news card: events within the buffer and headlines in the hour before the trade, with minutes before or after, and an amber badge "Opened during a news window." | P1 |
| NEWS-12 | News analytics: results near news versus quiet periods; shown only with at least 20 trades in each group. | P1 |
| NEWS-13 | Alerts before a high-impact event, in-app and browser notification, with user-chosen lead time. | P2 |

**Sentiment formula (version 1)**

Store all three model probabilities per headline. Intensity = 1 minus the neutral probability. The direction tag sets the sign; the model only sets the strength.

- Tagged headline: value = tag sign (+1 supportive, −1 weakening) × intensity.
- Untagged headline: value = positive probability minus negative probability, and its weight is multiplied by 0.3.
- Recency decay = 0.5 raised to (age in minutes ÷ half-life), half-life 30 minutes for the short windows.

```latex
w_i = \text{decay}_i \times \text{source}_i \times k_i, \qquad S = \frac{\sum_i w_i v_i}{\sum_i w_i}
```

Here k is 1 for tagged headlines and 0.3 for untagged ones, and S runs from −1 to +1. Also store the headline count. Save formula_version, half_life_min and the config used with every snapshot, and one contribution row per headline or event.

**Golden test (USD, 1-hour window, calculated at 14:00)**

| Headline | Tag | Intensity | Age (min) | Source weight | Weight | Value | Contribution |
|---|---|---|---|---|---|---|---|
| Fed officials signal more rate hikes may be needed | Hawkish (+1) | 0.70 | 10 | 1.0 | 0.794 | +0.70 | +0.556 |
| Weak consumer confidence reading | Miss (−1) | 0.85 | 20 | 1.0 | 0.630 | −0.85 | −0.536 |
| US jobs growth beats forecast | Beat (+1) | 0.90 | 30 | 1.0 | 0.500 | +0.90 | +0.450 |
| Oil slump eases inflation worries | none | n/a | 60 | 0.8 | 0.060 | +0.40 | +0.024 |

Sum of weights 1.984, sum of contributions 0.494, so the USD score is **+0.25**. If the EUR score is −0.10, the EUR/USD pair score is **−0.35**. The code must reproduce these numbers exactly. Further tests: older headlines weigh less, untagged headlines weigh less than tagged ones, and the formula shown in the explainer matches the computed score.

**Wording and legal rules for news**

- Say "tone" and "sentiment reads", never "bullish", "bearish", "signal", "forecast" or "prediction". No buy or sell indicator is shown from sentiment.
- Every sentiment screen carries: "This describes how current headlines read. It is not a forecast. This is not financial advice."
- Keyword-based direction tags can be wrong. The explainer says so and offers a Report a wrong tag button that saves feedback.
- Follow each provider's attribution and redistribution terms, and link back to the original article.

### 6.10 What the news and calendar feeds need

**1. Economic calendar provider (required).** Must supply: event name, currency or country, scheduled time, impact level, forecast, previous, **actual value published live after the release**, revisions, and a stable event id. It needs a commercial licence that allows showing the data in a paid or public app, and push delivery or a latency of a few seconds for actuals. Coverage must include the currencies you support and gold.

**2. Headline provider (required).** Must supply: headline text, source name, link to the original, publish time, and ideally currency or topic metadata. It needs WebSocket or streaming delivery, a licence that allows displaying headlines and storing them, and a stable id per item. Forex and macro coverage matters more than stock-ticker news.

**3. Historical headlines and calendar (recommended).** A few weeks of history so the sentiment board is not empty on first load and the 24-hour windows work.

**4. Scoring service (required, self-hosted).** A small server running FastAPI and the ProsusAI/finbert model, version pinned, with its licence checked on the model's Hugging Face page before launch. A modest CPU server is enough to start.

**5. Always-on worker (required).** A process that holds the provider connections, runs the snapshot job and writes to Supabase. It cannot run as a short serverless function. Host on a small VM or container service with automatic restart.

**6. Supabase Realtime (required).** Pushes new headlines, events and snapshots to the browser.

**7. Keys and settings.** NEWS_PROVIDER_KEY, CALENDAR_PROVIDER_KEY, SCORING_SERVICE_URL, SUPABASE_SERVICE_ROLE_KEY (worker only), METAAPI_TOKEN for broker sync.

**8. Data you maintain yourself.** A currency keyword dictionary (USD, EUR, GBP, JPY, XAU and others), a direction-tag keyword dictionary, per-event-type direction flags (higher is better or worse), source weights, and the typical surprise size per event for the surprise formula.

**Providers to evaluate.** These are candidates found in a quick search, not endorsements. Pricing, licence terms, latency and forex coverage were not verified; test each on a trial and measure real latency from provider publish time to your screen.

| Candidate | Why it may fit | What to check |
|---|---|---|
| FXStreet calendar via Acuity API | Economic calendar with actual, consensus and previous values; WebSocket streaming exists for some Acuity products | Whether live calendar actuals stream or only REST; commercial licence |
| Financial Modeling Prep (business or enterprise plan) | Economic calendar, forex news and WebSocket streaming; offers a plan for commercial display and redistribution | Calendar and news latency; whether forex news is pushed or polled; redistribution terms |
| Finlight | WebSocket API for real-time financial, market and geopolitical news | Forex and central-bank coverage; licence for display and storage; pricing tiers |
| QuoteMedia | Enterprise news and data feeds over WebSocket and REST | Cost; whether a startup plan exists |
| newsfilter.io | Real-time news stream | Mostly US stock-ticker news; weak fit for forex |

**Do not use** scraped Forex Factory or Investing.com data. Scraping is a legal and reliability risk for a commercial product, and snapshot scrapers return stale values for events in progress.

**Fallback for development:** use a free or delayed feed only to build the screens and pipeline. Label it in the app and treat it as not meeting the real-time targets.

### 6.10 Trading Window

- **Two modes (saved per user):**
  - **Paper trading:** simulated orders, no real money. Permanent badge: `"Paper trading, no real money."`
  - **Broker:** real orders sent to connected MT4/MT5 account via MetaApi bridge (token only, never password). Permanent red badge: `"LIVE: real money"` or `"DEMO account"` (detected from bridge). Locked until broker is connected in Settings, risk acknowledgement is ticked, and user types `LIVE`.
- **Charts:** `lightweight-charts` candlesticks with `1m, 5m, 15m, 30m, 1h, 4h, 1D, 1W` timeframes, crosshair OHLC, zoom/scroll, live last-price and Bid/Ask lines, draggable SL/TP lines for open positions/orders, neutral overlays only (MA, Volume), and loading/error/no-data/delayed-or-simulated states.
- **Symbols:** Dynamically loaded from active price source (`getSymbols`), grouped (Majors, Minors, Exotics, Metals, Indices, Crypto, Commodities), searchable, with Favourites and per-symbol specs (`pipSize`, `digits`, `contractSize`, `minLot`, `maxLot`, `lotStep`, `tickValue`).
- **Order panel & guardrails:** Bid/Ask/spread, lots, SL/TP (price or pips), live risk `$` and `%`, lots-from-risk helper, Market & Pending orders. Pre-order `lib/rules.ts` check on every order; Broker mode adds confirmation dialog, Kill Switch, daily-loss halt, max positions/lots limits, server-only execution, idempotency key, and audit log.
- **Disclaimers:** Paper: `"Simulated trading for practice. Not financial advice."` Broker: `"Leveraged trading can lose more than you invest. Past results do not show future results. Not financial advice."` No buy/sell suggestions or signals.

## 7. Formulas

All developers use these definitions, and each has an automated test.

- **Win rate** = winning trades ÷ total trades
- **R multiple** of a trade = profit or loss ÷ amount risked
- **Average R** = mean of all R multiples
- **Expectancy (R)** = (win rate × average winning R) − (loss rate × average losing R)
- **Profit factor** = total profit ÷ total loss (as a positive number)
- **Max drawdown** = largest drop from an equity-curve peak to the next low
- **Discipline score** = trades with no broken rules ÷ total trades in the period

Break-even trades count as neither wins nor losses. Division by zero returns an empty value, never an error or infinity.

## 8. Data model

Row-level security is on for every user table so a user can read and write only their own rows. This is the most important security step.

| Table | Key fields |
|---|---|
| profiles | id, email, name, currency, account_size, timezone |
| rules | id, user_id, max_risk_pct, max_daily_loss_pct, max_trades_day, session_start, session_end, require_stop, cooldown_min, active_from |
| trades | id, user_id, ticket, symbol, direction, open_time, close_time, entry, exit, stop_loss, lots, pnl, risk_pct, r_multiple, setup_tag, emotion_tag, followed_plan, notes, broke_rules (text list), deleted_at |
| screenshots | id, trade_id, url, kind (before or after) |
| tags | id, user_id, kind (setup or emotion), name |
| imports | id, user_id, source, row_count, skipped_count, created_at |
| reviews | id, user_id, week_start, summary (json), next_week_action (created now, used later) |

A unique index on (user_id, ticket) enforces deduplication. Times are stored in UTC.

**Additions for trade entry and news**

- trades gains entry_method (manual, quick, csv, statement, broker, screenshot), source_ref (for example broker ticket or import id), near_news and news_mode.
- broker_connections (new, row-level security): id, user_id, platform, account_login, token_ref (encrypted), status, last_sync_at.
- rules gains news_mode (avoid or ignore), news_buffer_before_min, news_buffer_after_min, news_impact_filter, news_currency_filter.
- Shared news tables, read-only for users and written only by server jobs: news_events, event_surprises, event_series_history, headlines, headline_scores (positive, negative, neutral probabilities, model_name, model_version), headline_tags (currency, direction_tag, tag_source keyword or model, matched_text), source_weights, sentiment_snapshots (currency, window, score, headline_count, formula_version, half_life_min, config json, computed_at), sentiment_contributions (snapshot_id, headline or event id, age_min, decay, source_weight, weight, value, contribution), trade_news_links.
- All news rows record their provider and use UTC timestamps.

## 9. Technical approach

- **Frontend:** Next.js (App Router), TypeScript, Tailwind, Recharts.
- **Backend:** Supabase (Postgres, Auth, Storage, Realtime, row-level security).
- **Logic:** rule evaluation, metrics and sentiment live in plain TypeScript modules with unit tests.

**Folder structure**

- app/ : dashboard, trades, trades/[id], rules, news, reviews, settings, onboarding
- components/ui/ : button, card, badge, table, inputs, modal
- components/charts/ : equity curve, bar chart
- lib/metrics.ts : formulas in section 7, with tests
- lib/rules.ts : rule-checking function, with tests
- lib/sentiment.ts : sentiment formula, with the golden test
- worker/ : provider connections, snapshot job, broker sync
- scoring-service/ : FastAPI and FinBERT
- data/ : mock trades (about 100 over 30 days), rules, tags, mock headlines and events

**Approach:** build every screen against mock data first, then connect the backend. The mock set must include trades that break each rule so every badge and state can be seen.

**News stack:** a Node or Python worker for provider connections and the snapshot job; a separate FastAPI service running FinBERT (ProsusAI/finbert, version pinned, licence checked before launch) on a modest CPU server; Supabase Realtime to push new headlines, events and snapshots to the browser; scheduled jobs for calendar backfill. Broker sync runs in the same worker through a licensed bridge using tokens.

## 10. Non-functional requirements

- **Security:** row-level security on all user tables; broker tokens encrypted; no passwords stored.
- **Privacy:** trading data is sensitive; delete-account removes all of a user's rows and files.
- **Performance:** trades table and dashboard load in under 2 seconds for 5,000 trades.
- **Real time:** targets in section 6.9.
- **Accessibility:** never rely on color alone, visible labels on all inputs, full keyboard use with visible focus.
- **Responsive:** dashboard main row stacks under 1024px; tables scroll sideways inside their card under 768px.
- **Correctness:** automated tests for every formula and every rule.

## 11. Milestones

Each milestone is usable on its own.

| # | Milestone | Outcome |
|---|---|---|
| M1 | Project setup, auth, database tables with RLS, app shell, design system, all routes as empty pages | Navigable skeleton |
| M2 | All entry methods except broker sync (manual, quick add, CSV, statement paste), trades table | Real data in the app |
| M3 | Rules page, versioned rules, rules engine, daily status | Discipline check works |
| M4 | Journal page with tags and notes (screenshots if time allows) | Trades can be reviewed |
| M5 | Dashboard: banner, stat cards, equity curve, breakdowns | Main screen complete |
| M6 | Settings basics, empty states, error states, mobile layout, disclaimer | Release candidate |

| **M7** | **Trading Window** | Paper & Broker (MT4/MT5 MetaApi) trading console with `lightweight-charts`, dynamic symbols, pre-order rules, kill switch, idempotency, and audit log. |

Test each milestone with the sample CSV of about 100 trades, including deliberate rule breaks.

**Added milestones for broker sync and news**

- **M7 Broker sync:** bridge adapter, connection settings, backfill, incremental sync, deduplication against other entry methods.
- **M8 News foundation:** provider adapters, live ingestion worker with push and polling fallback, calendar page, dashboard news strip, staleness handling, Realtime delivery.
- **M9 Sentiment:** scoring service, currency and direction tagging, snapshot job, sentiment board, golden test passing.
- **M10 Explainer and news rule:** Sentiment Explainer, Reproduce this score, News mode (Avoid), journal news card, news analytics.

## 12. Success metrics

- A new user logs trades within their first session.
- Zero formula defects found against the test suite and a hand-checked sample.
- Import of 100 rows completes in under 5 seconds with correct duplicate handling.
- Headlines reach the screen within the targets in section 6.9, measured from provider publish time.
- Testers can state, within five seconds of opening the dashboard, whether they are clear to trade.

## 13. Risks and legal

| Risk | Mitigation |
|---|---|
| Product read as financial advice | No signals, no suggested trades; disclaimer in footer: educational and informational, not financial advice |
| Wrong numbers | Tests for every formula; "small sample" note under 20 trades |
| Messy CSV formats across brokers | Column mapping, preview, problem-row download; start with MT4 and MT5 exports |
| Scope creep into playbooks and outcomes | Out of this release; revisit after M10 |
| Sensitive data exposure | RLS on all user tables; test by trying to read another user's rows |
| Regulation varies by country | Get local legal advice before marketing in any market |

**Additional risks for news and broker sync**

- **Real time costs money.** Push feeds with commercial licences are paid; delayed feeds break the targets in section 6.9. Settle the provider before building M8.
- **Tone is not direction.** FinBERT reads wording, so a hawkish headline can read negative. The formula lets the direction tag set the sign; keep keyword tags visible as possibly wrong.
- **Latency.** Markets react faster than any scored headline; the UI never implies the user can act on sentiment in time.
- **Provider terms.** Check storage, redistribution and attribution terms; show headline, source and link only.
- **Broker credentials.** Use tokens, encrypt them, never store passwords, and test that one user cannot read another user's connection.
- **Time zones.** Store UTC everywhere; most news and import bugs come from mixed time zones.

## 14. Open questions

1. Which markets first: forex and gold only, or stocks and futures too?
2. Which broker export format do the first users have (MT4, MT5, cTrader)?
3. Product name, logo and brand colors (use your own).
4. Is Google sign-in needed for launch?
5. Should screenshots be in the first release or deferred?

**Further open questions**

1. Which licensed provider for real-time headlines and for the economic calendar, and what is the monthly budget?
2. Which broker bridge for MT4/MT5 sync, and which platforms must be supported on day one?
3. Should Trade the news (playbooks) stay out, or move into the next release?
4. Which currencies and instruments get sentiment first (eight majors plus gold)?

## 15. Later phases (not in this PRD)

In rough order: weekly review generation, Stripe billing, playbooks with paper mode and backtests, historical outcomes. Each is described in the full build spec and should get its own PRD when scheduled.

## 16. Kickoff prompt for Claude Code

Build the Foundation MVP of a trading discipline app using Next.js, TypeScript, Tailwind, Recharts and Supabase. Create the app shell and routes (dashboard, trades, trades/[id], rules, news, reviews, settings, onboarding), the reusable UI components, and the database tables with row-level security. Then implement, in order: every trade-entry method (manual full form, quick add, CSV, statement paste, broker sync) through one shared validator with ticket-based deduplication; the trades table with filters and pagination; the rules engine and versioned rules; the journal page with tags and auto-saving notes; and the dashboard with today's status, stat cards, equity curve and breakdowns. Build against mock data first. Put formulas in lib/metrics.ts and rule checks in lib/rules.ts with unit tests. Reviews and billing are placeholder pages only. Never show buy or sell suggestions. Explain each file you create.

## 17. Handing this PRD to Antigravity

**Setup**

1. Save this file as PRD.md in the project root.
2. Create a .env.example with: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, NEWS_PROVIDER_KEY, CALENDAR_PROVIDER_KEY, METAAPI_TOKEN, SCORING_SERVICE_URL. Never commit real keys.
3. Give the agent one milestone at a time, not the whole PRD at once.

**Rules for the agent (put in the workspace rules or AGENTS.md)**

- PRD.md is the source of truth. Do not build anything listed as Out or as a non-goal.
- Before coding each milestone, write a short implementation plan and wait for approval.
- Build screens against mock data first, then connect Supabase.
- Row-level security on every user table; news tables are read-only for users.
- All times are stored in UTC.
- Formulas and rule checks live in lib/metrics.ts and lib/rules.ts; sentiment in lib/sentiment.ts. Each has unit tests, including the golden test in section 6.9.
- Never show buy or sell suggestions. Sentiment is described as tone, never as a forecast.
- After each milestone, run the tests and list what was built and what is still missing.

**First prompt to paste**

Read PRD.md fully. Do not write code yet. Summarise the scope, list your assumptions and open questions, then propose an implementation plan for milestone M1 only: project setup, authentication, database tables with row-level security, the app shell, the design-system components and every route as an empty page.

**Prompt for each later milestone**

Implement milestone M<number> from PRD.md. Write a plan first and wait for my approval. Then build it with tests, and report which requirement IDs (for example IMP-2, RUL-6, NEWS-3) are done.
