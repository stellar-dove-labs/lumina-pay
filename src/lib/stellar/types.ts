export type StellarNetwork = "testnet" | "mainnet";

export interface NetworkConfig {
  id: StellarNetwork;
  label: string;
  passphrase: string;
  horizonUrl: string;
  sorobanRpcUrl: string;
  explorerBaseUrl: string;
  usdcIssuer: string;
  eurcIssuer: string;
}

export const STELLAR_NETWORKS: Record<StellarNetwork, NetworkConfig> = {
  testnet: {
    id: "testnet",
    label: "Stellar Testnet",
    passphrase: "Test SDF Network ; September 2015",
    horizonUrl: "https://horizon-testnet.stellar.org",
    sorobanRpcUrl: "https://soroban-testnet.stellar.org",
    explorerBaseUrl: "https://stellar.expert/explorer/testnet",
    usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    eurcIssuer: "GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO",
  },
  mainnet: {
    id: "mainnet",
    label: "Stellar Public Mainnet",
    passphrase: "Public Global Stellar Network ; September 2015",
    horizonUrl: "https://horizon.stellar.org",
    sorobanRpcUrl: "https://mainnet.sorobanrpc.com",
    explorerBaseUrl: "https://stellar.expert/explorer/public",
    usdcIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    eurcIssuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
  },
};

export type AssetCode = "XLM" | "USDC" | "EURC";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  /** Unit price as decimal string (up to 7 decimal places). */
  unitPrice: string;
}

export interface SplitRecipient {
  label: string;
  address: string;
  /** Basis points out of 10,000 (e.g., 5000 = 50.00%). */
  shareBps: number;
}

export interface InvoicePayload {
  version: 1;
  id: string;
  title: string;
  issuerName: string;
  network: StellarNetwork;
  destination: string;
  assetCode: AssetCode;
  assetIssuer?: string;
  memo?: string;
  dueDate?: string;
  items: InvoiceLineItem[];
  splits?: SplitRecipient[];
}

export interface SplitAllocation {
  label: string;
  address: string;
  shareBps: number;
  amountStroops: bigint;
  amountFormatted: string;
}

export interface AccountBalance {
  assetCode: string;
  assetIssuer?: string;
  balance: string;
}

export interface ReceiptVerificationRequest {
  txHash: string;
  network: StellarNetwork;
  expectedDestination?: string;
  expectedAssetCode?: string;
  expectedAssetIssuer?: string;
  expectedMinAmount?: string;
  expectedMemo?: string;
  expectedPayments?: Array<{ destination: string; minimumAmount: string }>;
}

export interface ReceiptVerificationResult {
  verified: boolean;
  txHash: string;
  network: StellarNetwork;
  ledger?: number;
  createdAt?: string;
  memo?: string;
  matchedPayment?: {
    from: string;
    to: string;
    assetCode: string;
    assetIssuer?: string;
    amount: string;
  };
  matchedPayments?: Array<{
    from: string;
    to: string;
    assetCode: string;
    assetIssuer?: string;
    amount: string;
  }>;
  explorerUrl: string;
  reasons: string[];
}
