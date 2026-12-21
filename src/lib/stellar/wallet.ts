/**
 * SSR-safe browser adapter for Freighter / Stellar Web Wallets.
 * Keeps Lumina Pay 100% non-custodial: secret keys never leave the user's wallet extension.
 */

interface FreighterApi {
  isConnected?: () => Promise<boolean>;
  requestAccess?: () => Promise<string | { address: string; error?: string }>;
  getPublicKey?: () => Promise<string>;
  signTransaction?: (
    xdr: string,
    opts?: { networkPassphrase?: string; address?: string }
  ) => Promise<string | { signedTxXdr: string; error?: string }>;
}

declare global {
  interface Window {
    freighterApi?: FreighterApi;
  }
}

export function isFreighterAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.freighterApi);
}

export async function connectFreighterWallet(): Promise<{
  address: string;
  provider: "freighter";
}> {
  if (!isFreighterAvailable() || !window.freighterApi) {
    throw new Error(
      "Freighter wallet extension not detected. Install Freighter from freighter.app to sign transactions."
    );
  }

  const api = window.freighterApi;
  if (api.requestAccess) {
    const res = await api.requestAccess();
    if (typeof res === "string" && res.startsWith("G")) {
      return { address: res, provider: "freighter" };
    }
    if (typeof res === "object" && res !== null) {
      if (res.error) throw new Error(res.error);
      if (res.address) return { address: res.address, provider: "freighter" };
    }
  }

  if (api.getPublicKey) {
    const pub = await api.getPublicKey();
    if (pub) return { address: pub, provider: "freighter" };
  }

  throw new Error("Could not retrieve public key from Freighter wallet.");
}
