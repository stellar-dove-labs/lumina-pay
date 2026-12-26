import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  assertWalletNetwork,
  createWalletAdapter,
  type WalletProviderApi,
} from "../src/lib/stellar/wallet.js";

const ADDRESS = "GCAUUSJ7YGPLYGB3OW7INK5PM4LESPKUZL6OISODVCX6N6P2AIWECCVO";
const TESTNET = "Test SDF Network ; September 2015";
const MAINNET = "Public Global Stellar Network ; September 2015";

function mockApi(overrides: Partial<WalletProviderApi> = {}): WalletProviderApi {
  return {
    async requestAccess() { return { address: ADDRESS }; },
    async getAddress() { return { address: ADDRESS }; },
    async getNetworkDetails() { return { networkPassphrase: TESTNET }; },
    async signTransaction() { return { signedTxXdr: "signed-xdr" }; },
    async disconnect() { return {}; },
    ...overrides,
  };
}

describe("Stellar wallet adapter contract", () => {
  it("connects only after permission and reports the detected network", async () => {
    const api = mockApi();
    const adapter = createWalletAdapter(async () => api, "mock", "Mock wallet");
    const previousWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    try {
      const session = await adapter.connect("testnet");
      assert.equal(session.address, ADDRESS);
      assert.equal(session.adapterId, "mock");
      assert.equal(session.networkPassphrase, TESTNET);
    } finally {
      Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
    }
  });

  it("blocks wallet network mismatches before connect and before signing", async () => {
    assert.throws(() => assertWalletNetwork(TESTNET, MAINNET), /network mismatch/i);
    const adapter = createWalletAdapter(async () => mockApi({
      async getNetworkDetails() { return { networkPassphrase: MAINNET }; },
    }), "mock", "Mock wallet");
    const previousWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    try {
      await assert.rejects(() => adapter.connect("testnet"), /network mismatch/i);
      let networkCalls = 0;
      const switchesNetwork = createWalletAdapter(async () => mockApi({
        async getNetworkDetails() {
          networkCalls += 1;
          return { networkPassphrase: networkCalls === 1 ? TESTNET : MAINNET };
        },
      }), "mock", "Mock wallet");
      const session = await switchesNetwork.connect("testnet");
      await assert.rejects(() => switchesNetwork.signTransaction("xdr", session), /network mismatch/i);
    } finally {
      Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
    }
  });

  it("surfaces permission rejection and refuses an account change before signing", async () => {
    const denied = createWalletAdapter(async () => mockApi({
      async requestAccess() { return { address: "", error: { message: "User rejected permission" } }; },
    }), "mock", "Mock wallet");
    const previousWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    try {
      await assert.rejects(() => denied.connect("testnet"), /User rejected permission/);
      const changedAccount = createWalletAdapter(async () => mockApi({
        async getAddress() { return { address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" }; },
      }), "mock", "Mock wallet");
      const session = {
        address: ADDRESS,
        adapterId: "mock",
        provider: "Mock wallet",
        network: "testnet" as const,
        networkPassphrase: TESTNET,
      };
      await assert.rejects(() => changedAccount.signTransaction("xdr", session), /account changed/);
    } finally {
      Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
    }
  });

  it("disconnects without retaining the active account and handles SSR safely", async () => {
    let disconnected = false;
    const adapter = createWalletAdapter(async () => mockApi({
      async disconnect() { disconnected = true; return {}; },
    }), "mock", "Mock wallet");
    const previousWindow = globalThis.window;
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    try {
      await adapter.disconnect();
      assert.equal(disconnected, true);
    } finally {
      Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true });
    }
    const ssrAdapter = createWalletAdapter(async () => mockApi(), "mock", "Mock wallet");
    await assert.rejects(() => ssrAdapter.connect("testnet"), /browser only/);
  });
});
