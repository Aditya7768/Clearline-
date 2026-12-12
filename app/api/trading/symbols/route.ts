import { NextResponse } from "next/server";
import { SimulatedPriceAdapter } from "@/lib/price-adapter";

export async function GET() {
  const adapter = new SimulatedPriceAdapter();
  const symbols = await adapter.getSymbols();
  return NextResponse.json({ symbols });
}
