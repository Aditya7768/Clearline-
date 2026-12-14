Clearline

News and trade with guardrails, in one place.

Traders lose money mostly because they break their own rules, not because their strategy is bad. Clearline records your trades, checks each one against rules you set in advance, and shows where your discipline slips. It also puts market news next to your trading, so you can see how each entry lines up with the headlines and scheduled releases around it.

The home screen answers one question: am I clear to trade today, or should I stop?

Live demo: https://clearline-mu.vercel.app

Clearline is for educational and informational purposes only. It is not financial advice and not a recommendation to buy or sell. It gives no buy or sell signals and does not place trades.
Who it is for

Retail forex, gold and futures traders who already have a strategy but are inconsistent. They keep a spreadsheet or no journal at all, and give up on journals because manual entry is tedious.

The core job: "Tell me honestly whether I followed my own rules, and what it cost me when I didn't."
Features
Dashboard – status banner (clear to trade, news window, or stop for today), loss and trade-count meters, stat cards (today's result, win rate, profit factor, discipline score), equity curve, breakdowns by symbol, weekday, setup and emotion, and recent trades.
Trades – a filterable, sortable table with pagination. Add trades by hand, with quick add, or by CSV import. Edit, clone, close open trades, and soft-delete.
Journal – review one trade at a time: rule check, "did you follow your plan?" switch, setup and emotion tags, and auto-saving notes.
Rules (guardrails) – set limits and every trade is checked against them. Rule changes are versioned, so a past trade is judged by the rules that were active when it opened.
News – a headlines feed tagged by currency and direction (Hawkish, Dovish, Risk-on and so on), a currency sentiment board, an economic calendar, and a view of how your trades performed around news.
Trading console – paper and broker modes with position limits and a kill switch.
Accounts – email and password sign-in through Supabase.
The rules engine
Rule	Broken when
Max risk per trade	a trade risks more than the limit
Max daily loss	the day's total loss reaches the limit
Max trades per day	one more trade is opened than allowed
Allowed sessions	a trade opens outside the time window
Require stop loss	a trade has no stop loss
Cool-down after a loss	a trade opens within the window after a loss
News mode (Avoid or Ignore)	a trade opens close to a scheduled high-impact release
Defaults for new users: 1% risk per trade, 3% daily loss, 3 trades per day. Rules only warn and record. They never block orders.

Product principles
One question per screen.
Plain words: "You broke your max risk rule", not "Risk parameter violation."
Never shame. Rule breaks are shown as information, with the cost in money.
Every empty screen has one next action.
No signals, no advice.
