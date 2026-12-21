import { InvoicePayload, STELLAR_NETWORKS, StellarNetwork } from "./types.js";
import { computeInvoiceTotalStroops } from "./validation.js";

export interface SorobanRpcStatus {
  healthy: boolean;
  latestLedger: number | null;
  rpcUrl: string;
}

export async function fetchSorobanStatus(
  network: StellarNetwork,
  fetchImpl: typeof fetch = fetch
): Promise<SorobanRpcStatus> {
  const { sorobanRpcUrl } = STELLAR_NETWORKS[network];
  try {
    const res = await fetchImpl(sorobanRpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
    });
    if (!res.ok) {
      return { healthy: false, latestLedger: null, rpcUrl: sorobanRpcUrl };
    }
    const json = (await res.json()) as {
      result?: { status?: string; latestLedger?: number };
    };
    return {
      healthy: json.result?.status === "healthy",
      latestLedger: json.result?.latestLedger ?? null,
      rpcUrl: sorobanRpcUrl,
    };
  } catch {
    return { healthy: false, latestLedger: null, rpcUrl: sorobanRpcUrl };
  }
}

/**
 * Generates a ready-to-run `stellar contract invoke` command targeting the deployed
 * `soroban-stream-vault` contract to convert an invoice into a linear vesting stream.
 */
export function buildStreamVaultCliCommand(
  invoice: InvoicePayload,
  senderAddress: string,
  tokenContractId: string,
  durationSeconds = 30 * 24 * 3600
): string {
  const net = STELLAR_NETWORKS[invoice.network];
  const contractId = net.streamVaultContractId ?? "<STREAM_VAULT_CONTRACT_ID>";
  const totalStroops = computeInvoiceTotalStroops(invoice.items).toString();
  const start = Math.floor(Date.now() / 1000) + 60;
  const end = start + durationSeconds;

  return [
    `stellar contract invoke \\`,
    `  --id ${contractId} \\`,
    `  --network ${invoice.network} \\`,
    `  --source <YOUR_IDENTITY> \\`,
    `  -- create_stream \\`,
    `  --sender ${senderAddress} \\`,
    `  --recipient ${invoice.destination} \\`,
    `  --token ${tokenContractId} \\`,
    `  --total_amount ${totalStroops} \\`,
    `  --schedule '{"start_time":${start},"cliff_time":${start},"end_time":${end}}' \\`,
    `  --cancelable true`,
  ].join("\n");
}
