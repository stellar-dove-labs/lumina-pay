import { NextRequest, NextResponse } from "next/server";

import { verifyPaymentReceipt } from "@/lib/stellar/horizon";
import { StellarNetwork } from "@/lib/stellar/types";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const txHash = (sp.get("txHash") ?? "").trim();
  const networkRaw = sp.get("network");
  if (networkRaw !== "testnet" && networkRaw !== "mainnet") {
    return NextResponse.json({ error: "Network must be testnet or mainnet." }, { status: 400 });
  }
  const network: StellarNetwork = networkRaw;

  if (!txHash || txHash.length > 64) {
    return NextResponse.json(
      { error: "Missing required query parameter: txHash" },
      { status: 400 }
    );
  }

  let expectedPayments: Array<{ destination: string; minimumAmount: string }> | undefined;
  const encodedPayments = sp.get("expectedPayments");
  if (encodedPayments) {
    if (encodedPayments.length > 4_096) {
      return NextResponse.json({ error: "Expected payment list is too large." }, { status: 400 });
    }
    try {
      const parsed: unknown = JSON.parse(encodedPayments);
      if (
        !Array.isArray(parsed) ||
        parsed.some(
          (entry) =>
            typeof entry !== "object" ||
            entry === null ||
            typeof (entry as { destination?: unknown }).destination !== "string" ||
            typeof (entry as { minimumAmount?: unknown }).minimumAmount !== "string"
        )
      ) {
        throw new Error("Expected an array of payment objects.");
      }
      expectedPayments = parsed.map((entry) => ({
        destination: (entry as { destination: string }).destination,
        minimumAmount: (entry as { minimumAmount: string }).minimumAmount,
      }));
    } catch {
      return NextResponse.json({ error: "Expected payment list is malformed." }, { status: 400 });
    }
  }

  try {
    const result = await verifyPaymentReceipt({
      txHash,
      network,
      expectedDestination: sp.get("expectedDestination") ?? undefined,
      expectedAssetCode: sp.get("expectedAssetCode") ?? undefined,
      expectedAssetIssuer: sp.get("expectedAssetIssuer") ?? undefined,
      expectedMinAmount: sp.get("expectedMinAmount") ?? undefined,
      expectedMemo: sp.get("expectedMemo") ?? undefined,
      expectedPayments,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Receipt verification failed." },
      { status: 502 }
    );
  }
}
