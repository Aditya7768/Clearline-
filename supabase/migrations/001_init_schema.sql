-- Clearline Trading Discipline Platform — Initial Schema & Row-Level Security
-- All timestamps are stored in UTC (timestamptz).

create extension if not exists "pgcrypto";

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  currency text not null default 'USD',
  account_size numeric(14,2) not null default 25000,
  timezone text not null default 'UTC',
  onboarding_completed boolean not null default false,
  alert_lead_minutes integer not null default 15,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. Versioned Rules
create table if not exists public.rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  max_risk_pct numeric(6,2) not null default 1.0,
  max_risk_enabled boolean not null default true,
  max_daily_loss_pct numeric(6,2) not null default 3.0,
  max_daily_loss_enabled boolean not null default true,
  max_trades_day integer not null default 3,
  max_trades_enabled boolean not null default true,
  session_start text not null default '08:00',
  session_end text not null default '12:00',
  allowed_sessions_enabled boolean not null default false,
  require_stop boolean not null default true,
  cooldown_min integer not null default 15,
  cooldown_enabled boolean not null default false,
  news_mode text not null default 'ignore' check (news_mode in ('avoid', 'ignore')),
  news_buffer_before_min integer not null default 30,
  news_buffer_after_min integer not null default 30,
  news_impact_filter text not null default 'high' check (news_impact_filter in ('high', 'medium')),
  news_currency_filter text[] not null default array['USD','EUR','GBP','XAU'],
  active_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_rules_user_active_from on public.rules(user_id, active_from desc);
alter table public.rules enable row level security;

create policy "Users can manage own rules"
  on public.rules for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Trades
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ticket text,
  symbol text not null,
  direction text not null check (direction in ('Buy', 'Sell')),
  open_time timestamptz not null,
  close_time timestamptz,
  entry numeric(18,6) not null,
  exit numeric(18,6),
  stop_loss numeric(18,6),
  take_profit numeric(18,6),
  lots numeric(12,4) not null,
  fees numeric(14,2) not null default 0,
  pnl numeric(14,2),
  risk_pct numeric(8,4),
  r_multiple numeric(8,4),
  setup_tag text,
  emotion_tag text,
  followed_plan boolean,
  notes text not null default '',
  broke_rules jsonb not null default '[]'::jsonb,
  entry_method text not null default 'manual' check (entry_method in ('manual','quick','csv','statement','broker','screenshot')),
  source_ref text,
  near_news boolean not null default false,
  news_mode text not null default 'ignore' check (news_mode in ('avoid','ignore')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_trades_user_ticket_unique
  on public.trades(user_id, ticket)
  where ticket is not null and deleted_at is null;

create index if not exists idx_trades_user_open_time
  on public.trades(user_id, open_time desc);

alter table public.trades enable row level security;

create policy "Users can manage own trades"
  on public.trades for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Screenshots
create table if not exists public.screenshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  url text not null,
  kind text not null check (kind in ('before', 'after')),
  created_at timestamptz not null default now()
);

alter table public.screenshots enable row level security;

create policy "Users can manage own screenshots"
  on public.screenshots for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Tags
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('setup', 'emotion')),
  name text not null,
  created_at timestamptz not null default now(),
  unique(user_id, kind, name)
);

alter table public.tags enable row level security;

create policy "Users can manage own tags"
  on public.tags for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Imports
create table if not exists public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  row_count integer not null default 0,
  skipped_count integer not null default 0,
  problem_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.imports enable row level security;

create policy "Users can manage own imports"
  on public.imports for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Reviews (structure created now, populated in later phase)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  summary jsonb not null default '{}'::jsonb,
  next_week_action text not null default '',
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

create policy "Users can manage own reviews"
  on public.reviews for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 8. Broker Connections (token_ref encrypted; passwords never stored)
create table if not exists public.broker_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('MT4', 'MT5', 'cTrader')),
  account_login text not null,
  token_ref text not null,
  status text not null default 'connected' check (status in ('connected','syncing','reconnecting','disconnected','error')),
  last_sync_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.broker_connections enable row level security;

create policy "Users can manage own broker connections"
  on public.broker_connections for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- Shared News & Sentiment Tables (read-only for authenticated users; written by service role worker)
-- ============================================================================

create table if not exists public.news_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  currency text not null,
  impact text not null check (impact in ('high', 'medium', 'low')),
  event text not null,
  scheduled_at timestamptz not null,
  actual numeric(18,6),
  forecast numeric(18,6),
  previous numeric(18,6),
  unit text not null default '',
  direction_flag text not null default 'higher_better' check (direction_flag in ('higher_better','higher_worse')),
  typical_surprise numeric(18,6) not null default 1,
  updated_at timestamptz not null default now(),
  unique(provider, external_id)
);

alter table public.news_events enable row level security;
create policy "Authenticated users can read news_events"
  on public.news_events for select
  using (auth.role() = 'authenticated');

create table if not exists public.event_surprises (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.news_events(id) on delete cascade,
  surprise numeric(12,4) not null,
  outcome_status text not null check (outcome_status in ('better','worse','inline')),
  computed_at timestamptz not null default now()
);

alter table public.event_surprises enable row level security;
create policy "Authenticated users can read event_surprises"
  on public.event_surprises for select
  using (auth.role() = 'authenticated');

create table if not exists public.event_series_history (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  currency text not null,
  released_at timestamptz not null,
  actual numeric(18,6),
  forecast numeric(18,6)
);

alter table public.event_series_history enable row level security;
create policy "Authenticated users can read event_series_history"
  on public.event_series_history for select
  using (auth.role() = 'authenticated');

create table if not exists public.headlines (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  source text not null,
  title text not null,
  url text not null,
  published_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(provider, external_id)
);

alter table public.headlines enable row level security;
create policy "Authenticated users can read headlines"
  on public.headlines for select
  using (auth.role() = 'authenticated');

create table if not exists public.headline_scores (
  id uuid primary key default gen_random_uuid(),
  headline_id uuid not null references public.headlines(id) on delete cascade,
  positive numeric(6,4) not null,
  negative numeric(6,4) not null,
  neutral numeric(6,4) not null,
  model_name text not null,
  model_version text not null,
  scored_at timestamptz not null default now()
);

alter table public.headline_scores enable row level security;
create policy "Authenticated users can read headline_scores"
  on public.headline_scores for select
  using (auth.role() = 'authenticated');

create table if not exists public.headline_tags (
  id uuid primary key default gen_random_uuid(),
  headline_id uuid not null references public.headlines(id) on delete cascade,
  currency text not null,
  direction_tag text not null,
  tag_source text not null check (tag_source in ('keyword', 'model')),
  matched_text text
);

alter table public.headline_tags enable row level security;
create policy "Authenticated users can read headline_tags"
  on public.headline_tags for select
  using (auth.role() = 'authenticated');

create table if not exists public.source_weights (
  source text primary key,
  weight numeric(5,2) not null default 1.0
);

alter table public.source_weights enable row level security;
create policy "Authenticated users can read source_weights"
  on public.source_weights for select
  using (auth.role() = 'authenticated');

create table if not exists public.sentiment_snapshots (
  id uuid primary key default gen_random_uuid(),
  currency text not null,
  "window" text not null check ("window" in ('15m','1h','4h','24h')),
  score numeric(6,4) not null,
  headline_count integer not null default 0,
  formula_version text not null,
  model_version text not null,
  half_life_min integer not null,
  config jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now()
);

alter table public.sentiment_snapshots enable row level security;
create policy "Authenticated users can read sentiment_snapshots"
  on public.sentiment_snapshots for select
  using (auth.role() = 'authenticated');

create table if not exists public.sentiment_contributions (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.sentiment_snapshots(id) on delete cascade,
  headline_id uuid references public.headlines(id) on delete set null,
  event_id uuid references public.news_events(id) on delete set null,
  age_min numeric(10,2) not null,
  decay numeric(10,6) not null,
  source_weight numeric(6,2) not null,
  weight numeric(10,6) not null,
  value numeric(10,6) not null,
  contribution numeric(10,6) not null
);

alter table public.sentiment_contributions enable row level security;
create policy "Authenticated users can read sentiment_contributions"
  on public.sentiment_contributions for select
  using (auth.role() = 'authenticated');

create table if not exists public.trade_news_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trade_id uuid not null references public.trades(id) on delete cascade,
  event_id uuid references public.news_events(id) on delete set null,
  headline_id uuid references public.headlines(id) on delete set null,
  minutes_offset integer not null
);

alter table public.trade_news_links enable row level security;
create policy "Users can manage own trade_news_links"
  on public.trade_news_links for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Keyword tag feedback table (PRD 6.9: Report a wrong tag)
create table if not exists public.tag_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  headline_id text not null,
  reported_tag text not null,
  suggested_tag text,
  note text,
  created_at timestamptz not null default now()
);

alter table public.tag_feedback enable row level security;
create policy "Users can submit own tag feedback"
  on public.tag_feedback for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
