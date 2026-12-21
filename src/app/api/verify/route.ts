import { NextRequest, NextResponse } from "next/server";

import { verifyPaymentReceipt } from "@/lib/stellar/horizon";
import { StellarNetwork } from "@/lib/stellar/types";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const txHash = sp.get("txHash") ?? "";
  const networkRaw = sp.get("network") ?? "testnet";
  const network: StellarNetwork = networkRaw === "mainnet" ? "mainnet" : "testnet";

  if (!txHash) {
    return NextResponse.json(
      { error: "Missing required query parameter: txHash" },
      { status: 400 }
    );
  }

  const result = await verifyPaymentReceipt({
    txHash,
    network,
    expectedDestination: sp.get("expectedDestination") ?? undefined,
    expectedAssetCode: sp.get("expectedAssetCode") ?? undefined,
    expectedMinAmount: sp.get("expectedMinAmount") ?? undefined,
    expectedMemo: sp.get("expectedMemo") ?? undefined,
  });

  return NextResponse.json(result, { status: 200 });
}
