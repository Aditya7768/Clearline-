import { NextResponse } from "next/server";
import { MetaApiOrderBridge } from "@/lib/broker-execution";

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      accountId?: string;
      positionId: string;
      stopLoss: number | null;
      takeProfit: number | null;
    };
    const token = process.env.METAAPI_TOKEN ?? "";
    const accountId = body.accountId || process.env.METAAPI_ACCOUNT_ID || "";
    const bridge = new MetaApiOrderBridge();
    const result = await bridge.modifyPosition(
      accountId,
      token,
      body.positionId,
      body.stopLoss,
      body.takeProfit
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json()) as {
      accountId?: string;
      positionId: string;
      volume?: number;
    };
    const token = process.env.METAAPI_TOKEN ?? "";
    const accountId = body.accountId || process.env.METAAPI_ACCOUNT_ID || "";
    const bridge = new MetaApiOrderBridge();
    const result = await bridge.closePosition(
      accountId,
      token,
      body.positionId,
      body.volume
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
