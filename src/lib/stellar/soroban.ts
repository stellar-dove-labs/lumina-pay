import { STELLAR_NETWORKS, StellarNetwork } from "./types.js";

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
