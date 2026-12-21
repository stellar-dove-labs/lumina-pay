import { NextResponse } from "next/server";

import { STELLAR_NETWORKS } from "@/lib/stellar/types";

export async function GET() {
  return NextResponse.json({
    service: "lumina-pay",
    version: "0.1.0",
    networks: {
      testnet: {
        horizonUrl: STELLAR_NETWORKS.testnet.horizonUrl,
        sorobanRpcUrl: STELLAR_NETWORKS.testnet.sorobanRpcUrl,
        streamVaultContractId: STELLAR_NETWORKS.testnet.streamVaultContractId,
        revenueSplitterContractId: STELLAR_NETWORKS.testnet.revenueSplitterContractId,
      },
      mainnet: {
        horizonUrl: STELLAR_NETWORKS.mainnet.horizonUrl,
        sorobanRpcUrl: STELLAR_NETWORKS.mainnet.sorobanRpcUrl,
      },
    },
  });
}
