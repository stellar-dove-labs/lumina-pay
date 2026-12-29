import type { StellarNetwork } from "./types.js";
import { STELLAR_NETWORKS } from "./types.js";
import { isValidStellarAddress } from "./validation.js";

export interface WalletSession {
  address: string;
  adapterId: string;
  provider: string;
  network: StellarNetwork;
  networkPassphrase: string;
}

/** Provider contract shared by browser wallets; checkout depends only on this interface. */
export interface WalletAdapter {
  id: string;
  label: string;
  connect(network: StellarNetwork): Promise<WalletSession>;
  disconnect(): Promise<void>;
  signTransaction(xdr: string, session: WalletSession): Promise<string>;
}

type VarialApi = typeof import("@stellar/varial-sdk");
export interface WalletProviderApi {
  requestAccess(): Promise<{ address: string; error?: { message?: string } }>;
  getAddress(): Promise<{ address: string; error?: { message?: string } }>;
  getNetworkDetails(): Promise<{ networkPassphrase: string; error?: { message?: string } }>;
  signTransaction(
    xdr: string,
    options: { address: string; networkPassphrase: string }
  ): Promise<{ signedTxXdr: string; error?: { message?: string } }>;
  disconnect(): Promise<{ error?: { message?: string } }>;
}
let varialApi: VarialApi | null = null;
let varialApiPromise: Promise<VarialApi> | null = null;

function expectedPassphrase(network: StellarNetwork): string {
  return STELLAR_NETWORKS[network].passphrase;
}

export function assertWalletNetwork(expected: string, actual: string): void {
  if (!actual || actual !== expected) {
    throw new Error(
      `Wallet network mismatch. Lumina Pay expects ${expected}; the wallet reports ${actual || "an unknown network"}. Switch the wallet network before continuing.`
    );
  }
}

export function createWalletAdapter(
  loadApi: () => Promise<WalletProviderApi>,
  id: string,
  label: string
): WalletAdapter {
  return {
    id,
    label,

    async connect(network) {
      if (typeof window === "undefined") throw new Error("Wallet connections are available in a browser only.");
      const api = await loadApi();
      const access = await api.requestAccess();
      requireWalletSuccess(access, "connect");
      if (!access.address || !isValidStellarAddress(access.address)) {
        throw new Error("The wallet returned an invalid Stellar address.");
      }
      const details = await api.getNetworkDetails();
      requireWalletSuccess(details, "read its network");
      const passphrase = expectedPassphrase(network);
      assertWalletNetwork(passphrase, details.networkPassphrase);
      return { address: access.address, adapterId: id, provider: label, network, networkPassphrase: passphrase };
    },

    async disconnect() {
      const api = await loadApi();
      requireWalletSuccess(await api.disconnect(), "disconnect");
    },

    async signTransaction(xdr, session) {
      const api = await loadApi();
      const currentAddress = await api.getAddress();
      requireWalletSuccess(currentAddress, "read its account");
      if (currentAddress.address !== session.address) {
        throw new Error("The active wallet account changed. Reconnect before signing.");
      }
      const details = await api.getNetworkDetails();
      requireWalletSuccess(details, "read its network");
      assertWalletNetwork(session.networkPassphrase, details.networkPassphrase);
      const result = await api.signTransaction(xdr, {
        address: session.address,
        networkPassphrase: session.networkPassphrase,
      });
      requireWalletSuccess(result, "sign the payment");
      if (!result.signedTxXdr) throw new Error("The wallet returned no signed transaction.");
      return result.signedTxXdr;
    },
  };
}

async function getVarialApi(): Promise<VarialApi> {
  if (typeof window === "undefined") {
    throw new Error("Wallet connections are available in a browser only.");
  }
  if (varialApi) return varialApi;
  if (!varialApiPromise) {
    varialApiPromise = import("@stellar/varial-sdk")
      .then((api) => {
        varialApi = api;
        return api;
      })
      .catch((error) => {
        varialApiPromise = null;
        throw error;
      });
  }
  return varialApiPromise;
}

function requireWalletSuccess(result: { error?: { message?: string } }, action: string): void {
  if (result.error) {
    throw new Error(result.error.message || `The wallet could not ${action}.`);
  }
}

export const varialWalletAdapter = createWalletAdapter(
  async () => getVarialApi(),
  "varial",
  "Varial (Freighter compatible)"
);

/** Add future SEP-43 wallet adapters here without coupling them to payment code. */
export const walletAdapters: readonly WalletAdapter[] = [varialWalletAdapter];

export async function connectWallet(network: StellarNetwork): Promise<WalletSession> {
  try {
    const adapter = walletAdapters[0];
    if (!adapter) throw new Error("No Stellar wallet adapter is configured.");
    return await adapter.connect(network);
  } catch (error) {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      if (message.includes("reject") || message.includes("cancel") || message.includes("closed")) {
        throw new Error("Wallet connection was cancelled.");
      }
      throw error;
    }
    throw new Error("Could not connect to the selected Stellar wallet.");
  }
}

export async function disconnectWallet(adapterId = varialWalletAdapter.id): Promise<void> {
  const adapter = walletAdapters.find((candidate) => candidate.id === adapterId);
  if (!adapter) throw new Error("The connected wallet adapter is not available.");
  await adapter.disconnect();
}

export async function signWalletTransaction(
  xdr: string,
  session: WalletSession
): Promise<string> {
  try {
    const adapter = walletAdapters.find((candidate) => candidate.id === session.adapterId);
    if (!adapter) throw new Error("The connected wallet adapter is not available.");
    return await adapter.signTransaction(xdr, session);
  } catch (error) {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      if (message.includes("reject") || message.includes("cancel")) {
        throw new Error("Transaction signing was rejected in the wallet.");
      }
      throw error;
    }
    throw new Error("The wallet could not sign this transaction.");
  }
}
