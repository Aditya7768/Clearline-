import type { RawTradeInput } from "../lib/trade-entry";

export interface BrokerSyncAccount {
  id: string;
  platform: "MT4" | "MT5" | "cTrader";
  accountLogin: string;
  token: string;
  lastSyncAt: string | null;
}

export interface BrokerSyncResult {
  trades: RawTradeInput[];
  syncedAt: string;
}

export interface BrokerBridgeAdapter {
  backfillTrades(account: BrokerSyncAccount): Promise<BrokerSyncResult>;
  incrementalSync(account: BrokerSyncAccount): Promise<BrokerSyncResult>;
}

/**
 * MetaApi licensed bridge adapter (PRD 6.3).
 * Uses an encrypted API token (never a broker password).
 */
export class MetaApiBridgeAdapter implements BrokerBridgeAdapter {
  private baseUrl = "https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai";

  async backfillTrades(account: BrokerSyncAccount): Promise<BrokerSyncResult> {
    if (!account.token) {
      throw new Error("Missing MetaApi access token.");
    }
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    return this.fetchDeals(account, since);
  }

  async incrementalSync(account: BrokerSyncAccount): Promise<BrokerSyncResult> {
    if (!account.token) {
      throw new Error("Missing MetaApi access token.");
    }
    const since =
      account.lastSyncAt ??
      new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    return this.fetchDeals(account, since);
  }

  private async fetchDeals(
    account: BrokerSyncAccount,
    sinceIso: string
  ): Promise<BrokerSyncResult> {
    const nowIso = new Date().toISOString();
    const url = `${this.baseUrl}/users/current/accounts/${encodeURIComponent(account.accountLogin)}/history-deals/time/${encodeURIComponent(sinceIso)}/${encodeURIComponent(nowIso)}`;

    const res = await fetch(url, {
      headers: {
        "auth-token": account.token,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`MetaApi sync failed (${res.status})`);
    }

    const deals = (await res.json()) as Array<{
      id: string;
      positionId?: string;
      symbol?: string;
      type?: string;
      time?: string;
      volume?: number;
      price?: number;
      profit?: number;
      commission?: number;
      swap?: number;
    }>;

    const trades: RawTradeInput[] = deals
      .filter((d) => d.symbol && d.volume && d.price)
      .map((d) => ({
        ticket: d.positionId ?? d.id,
        symbol: d.symbol!,
        direction: /sell/i.test(d.type ?? "") ? "Sell" : "Buy",
        openTime: d.time ?? nowIso,
        closeTime: d.time ?? nowIso,
        entry: d.price!,
        exit: d.price!,
        lots: d.volume!,
        fees: (d.commission ?? 0) + (d.swap ?? 0),
        pnl: d.profit ?? 0,
        entryMethod: "broker",
        sourceRef: `metaapi:${account.accountLogin}`,
      }));

    return { trades, syncedAt: nowIso };
  }
}
