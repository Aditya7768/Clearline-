import type { OrderAuditEntry, Trade } from "./types";

export interface BrokerOrderRequest {
  idempotencyKey: string;
  symbol: string;
  actionType:
    | "ORDER_TYPE_BUY"
    | "ORDER_TYPE_SELL"
    | "ORDER_TYPE_BUY_LIMIT"
    | "ORDER_TYPE_SELL_LIMIT"
    | "ORDER_TYPE_BUY_STOP"
    | "ORDER_TYPE_SELL_STOP";
  volume: number;
  openPrice?: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  expiration?: string | null;
}

export interface BrokerOrderResponse {
  ok: boolean;
  ticket?: string;
  fillPrice?: number;
  error?: string;
  duplicate?: boolean;
}

export interface SafetyCheckInput {
  killSwitchActive: boolean;
  dailyLossReached: boolean;
  openPositionsCount: number;
  maxOpenPositions: number;
  lots: number;
  maxLotsPerOrder: number;
}

export function checkBrokerSafetyLimits(input: SafetyCheckInput): string | null {
  if (input.killSwitchActive) {
    return "Kill Switch is active. New broker orders are disabled until you re-enable trading.";
  }
  if (input.dailyLossReached) {
    return "Daily loss limit reached. New broker orders are halted until tomorrow.";
  }
  if (input.openPositionsCount >= input.maxOpenPositions) {
    return `Max open positions limit (${input.maxOpenPositions}) reached.`;
  }
  if (input.lots > input.maxLotsPerOrder) {
    return `Order size (${input.lots} lots) exceeds your max lots per order limit (${input.maxLotsPerOrder}).`;
  }
  return null;
}

export interface BrokerOrderBridge {
  placeOrder(accountId: string, token: string, req: BrokerOrderRequest): Promise<BrokerOrderResponse>;
  modifyPosition(
    accountId: string,
    token: string,
    positionId: string,
    stopLoss: number | null,
    takeProfit: number | null
  ): Promise<BrokerOrderResponse>;
  closePosition(
    accountId: string,
    token: string,
    positionId: string,
    volume?: number
  ): Promise<BrokerOrderResponse>;
}

export class MetaApiOrderBridge implements BrokerOrderBridge {
  private baseUrl = "https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai";

  async placeOrder(
    accountId: string,
    token: string,
    req: BrokerOrderRequest
  ): Promise<BrokerOrderResponse> {
    if (!token || !accountId) {
      return { ok: false, error: "Missing MetaApi account ID or token." };
    }
    try {
      const res = await fetch(
        `${this.baseUrl}/users/current/accounts/${encodeURIComponent(accountId)}/trade`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "auth-token": token,
          },
          body: JSON.stringify({
            actionType: req.actionType,
            symbol: req.symbol,
            volume: req.volume,
            openPrice: req.openPrice,
            stopLoss: req.stopLoss ?? undefined,
            takeProfit: req.takeProfit ?? undefined,
          }),
        }
      );
      const data = (await res.json()) as {
        stringCode?: string;
        message?: string;
        orderId?: string;
        positionId?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          error: data.message || data.stringCode || `Broker rejected order (${res.status})`,
        };
      }
      return {
        ok: true,
        ticket: data.positionId || data.orderId || `MT-${Date.now()}`,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Broker bridge connection failed.",
      };
    }
  }

  async modifyPosition(
    accountId: string,
    token: string,
    positionId: string,
    stopLoss: number | null,
    takeProfit: number | null
  ): Promise<BrokerOrderResponse> {
    if (!token || !accountId) {
      return { ok: false, error: "Missing MetaApi account ID or token." };
    }
    try {
      const res = await fetch(
        `${this.baseUrl}/users/current/accounts/${encodeURIComponent(accountId)}/trade`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "auth-token": token,
          },
          body: JSON.stringify({
            actionType: "POSITION_MODIFY",
            positionId,
            stopLoss: stopLoss ?? undefined,
            takeProfit: takeProfit ?? undefined,
          }),
        }
      );
      const data = (await res.json()) as { message?: string; stringCode?: string };
      if (!res.ok) {
        return { ok: false, error: data.message || data.stringCode || "Modify failed" };
      }
      return { ok: true, ticket: positionId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Modify failed" };
    }
  }

  async closePosition(
    accountId: string,
    token: string,
    positionId: string,
    volume?: number
  ): Promise<BrokerOrderResponse> {
    if (!token || !accountId) {
      return { ok: false, error: "Missing MetaApi account ID or token." };
    }
    try {
      const res = await fetch(
        `${this.baseUrl}/users/current/accounts/${encodeURIComponent(accountId)}/trade`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "auth-token": token,
          },
          body: JSON.stringify({
            actionType: volume ? "POSITION_PARTIAL" : "POSITION_CLOSE_ID",
            positionId,
            volume,
          }),
        }
      );
      const data = (await res.json()) as { message?: string; stringCode?: string };
      if (!res.ok) {
        return { ok: false, error: data.message || data.stringCode || "Close failed" };
      }
      return { ok: true, ticket: positionId };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Close failed" };
    }
  }
}

/**
 * Execute an order with idempotency and audit logging.
 */
export async function executeGuardedBrokerOrder(params: {
  bridge: BrokerOrderBridge;
  accountId: string;
  token: string;
  request: BrokerOrderRequest;
  safety: SafetyCheckInput;
  seenIdempotencyKeys: Set<string>;
  auditLog: OrderAuditEntry[];
}): Promise<BrokerOrderResponse> {
  const { bridge, accountId, token, request, safety, seenIdempotencyKeys, auditLog } = params;

  if (seenIdempotencyKeys.has(request.idempotencyKey)) {
    return {
      ok: false,
      duplicate: true,
      error: "Duplicate order blocked (idempotency key already used).",
    };
  }

  const safetyError = checkBrokerSafetyLimits(safety);
  if (safetyError) {
    auditLog.push({
      id: `audit-${Date.now()}`,
      mode: "broker",
      idempotencyKey: request.idempotencyKey,
      action: request.actionType,
      symbol: request.symbol,
      requestPayload: request as unknown as Record<string, unknown>,
      errorMessage: safetyError,
      createdAt: new Date().toISOString(),
    });
    return { ok: false, error: safetyError };
  }

  seenIdempotencyKeys.add(request.idempotencyKey);
  const response = await bridge.placeOrder(accountId, token, request);

  auditLog.push({
    id: `audit-${Date.now()}`,
    mode: "broker",
    idempotencyKey: request.idempotencyKey,
    action: request.actionType,
    symbol: request.symbol,
    requestPayload: request as unknown as Record<string, unknown>,
    responsePayload: response as unknown as Record<string, unknown>,
    errorMessage: response.error ?? null,
    createdAt: new Date().toISOString(),
  });

  return response;
}

/**
 * Deduplicate a closed console trade against existing trades (e.g. from broker-sync).
 */
export function isTicketAlreadyRecorded(
  existingTrades: Pick<Trade, "sourceRef">[],
  ticket: string
): boolean {
  if (!ticket) return false;
  return existingTrades.some(
    (t) => t.sourceRef && t.sourceRef.toLowerCase() === ticket.toLowerCase()
  );
}
