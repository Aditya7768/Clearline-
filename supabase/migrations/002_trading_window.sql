-- Trading Window: Paper & Broker (MT4/MT5 MetaApi) console tables with RLS

-- Extend entry_method check constraint if trades table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'trades_entry_method_check' AND table_name = 'trades'
  ) THEN
    ALTER TABLE trades DROP CONSTRAINT trades_entry_method_check;
    ALTER TABLE trades ADD CONSTRAINT trades_entry_method_check
      CHECK (entry_method IN ('manual', 'quick', 'csv', 'statement', 'broker', 'console_paper', 'console_broker'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS trading_console_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'paper' CHECK (mode IN ('paper', 'broker')),
  kill_switch_active BOOLEAN NOT NULL DEFAULT FALSE,
  broker_risk_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  broker_live_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  max_open_positions INTEGER NOT NULL DEFAULT 5,
  max_lots_per_order NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  favourite_symbols TEXT[] NOT NULL DEFAULT ARRAY['EURUSD', 'XAUUSD', 'GBPUSD', 'USDJPY'],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trading_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('paper', 'broker')),
  ticket TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
  lots NUMERIC(10, 4) NOT NULL,
  entry_price NUMERIC(18, 8) NOT NULL,
  stop_loss NUMERIC(18, 8),
  take_profit NUMERIC(18, 8),
  margin_used NUMERIC(18, 4) NOT NULL DEFAULT 0,
  risk_money NUMERIC(18, 4) NOT NULL DEFAULT 0,
  risk_pct NUMERIC(8, 4) NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TIMESTAMPTZ,
  exit_price NUMERIC(18, 8),
  realized_pnl NUMERIC(18, 4)
);

CREATE TABLE IF NOT EXISTS trading_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('paper', 'broker')),
  ticket TEXT NOT NULL,
  symbol TEXT NOT NULL,
  order_type TEXT NOT NULL CHECK (order_type IN ('BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP')),
  lots NUMERIC(10, 4) NOT NULL,
  trigger_price NUMERIC(18, 8) NOT NULL,
  stop_loss NUMERIC(18, 8),
  take_profit NUMERIC(18, 8),
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'filled', 'cancelled', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('paper', 'broker')),
  idempotency_key TEXT NOT NULL,
  action TEXT NOT NULL,
  symbol TEXT NOT NULL,
  request_payload JSONB NOT NULL,
  response_payload JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

ALTER TABLE trading_console_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own console settings" ON trading_console_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own trading positions" ON trading_positions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own trading orders" ON trading_orders
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users view own order audit log" ON order_audit_log
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
