import { NextResponse } from "next/server";
import {
  executeGuardedBrokerOrder,
  MetaApiOrderBridge,
  type BrokerOrderRequest,
  type SafetyCheckInput,
} from "@/lib/broker-execution";
import type { OrderAuditEntry } from "@/lib/types";

const seenKeys = new Set<string>();
const memoryAuditLog: OrderAuditEntry[] = [];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      accountId?: string;
      order: BrokerOrderRequest;
      safety: SafetyCheckInput;
    };

    if (!body?.order?.idempotencyKey || !body?.order?.symbol) {
      return NextResponse.json(
        { ok: false, error: "Invalid order payload." },
        { status: 400 }
      );
    }

    const token = process.env.METAAPI_TOKEN ?? "";
    const accountId = body.accountId || process.env.METAAPI_ACCOUNT_ID || "";
    const bridge = new MetaApiOrderBridge();

    const result = await executeGuardedBrokerOrder({
      bridge,
      accountId,
      token,
      request: body.order,
      safety: body.safety,
      seenIdempotencyKeys: seenKeys,
      auditLog: memoryAuditLog,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
