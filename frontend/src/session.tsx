// Who is connected, and the data the page shows.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useWallet } from "@meshsdk/react";

import { loadLedger, sharesOf, type Wallet } from "./chain";
import { companyKeyHash, MissingSetting } from "./config";
import type { Ledger } from "./types";

export type Session =
  | { kind: "disconnected" }
  /** `keyHash` is null for a script address; `wallet` is null until the wallet has answered. */
  | { kind: "connected"; role: "company" | "employee"; keyHash: string | null; wallet: Wallet | null };

/**
 * The payment key hash of a hex address (CIP-30 returns addresses as hex), or
 * null when its payment part is a script. Header types 0, 2, 4 and 6 have a
 * key as payment part; bytes 1 to 28 are its hash.
 */
export function paymentKeyHashOfHex(hex: string): string | null {
  const type = parseInt(hex.slice(0, 1), 16);
  if (![0, 2, 4, 6].includes(type) || hex.length < 58) return null;
  return hex.slice(2, 58).toLowerCase();
}

/**
 * Who is connected, asked from the wallet itself: the payment key of its
 * change address (CIP-30). Mesh's `address` can be a stale address from an
 * earlier connection, so it is not used to decide who you are.
 */
function useWalletKeyHash(connected: boolean, name: string | undefined): string | null | undefined {
  const [keyHash, setKeyHash] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setKeyHash(undefined);
    if (!connected || !name) return;
    let current = true;
    const extension = (window as { cardano?: Record<string, { enable(): Promise<{ getChangeAddress(): Promise<string> }> }> })
      .cardano?.[name];
    extension
      ?.enable()
      .then((api) => api.getChangeAddress())
      .then((hex) => current && setKeyHash(paymentKeyHashOfHex(hex)))
      .catch((e: unknown) => {
        console.warn("EquityLedger: could not read the wallet's address", e);
        if (current) setKeyHash(null);
      });
    return () => {
      current = false;
    };
  }, [connected, name]);
  return keyHash;
}

/** Works the session out: once per page, in SessionProvider. */
function useSessionState(): Session {
  const { connected, wallet, name } = useWallet();
  const walletKeyHash = useWalletKeyHash(connected, name);
  // Transactions need the wallet's name (for its CIP-30 connection) and its key.
  // One object per wallet, so effects that depend on it (shares) run once.
  const txWallet = useMemo(
    () => (name && walletKeyHash ? { mesh: wallet, name, keyHash: walletKeyHash } : null),
    [wallet, name, walletKeyHash],
  );

  // still asking the wallet: show "not connected" for that moment
  if (!connected || walletKeyHash === undefined) return { kind: "disconnected" };
  const keyHash = walletKeyHash;
  const company = companyKeyHash();
  if (!company) console.info("EquityLedger: VITE_COMPANY_ADDRESS is not set, so every wallet sees the employee view");
  return { kind: "connected", role: company && keyHash === company ? "company" : "employee", keyHash, wallet: txWallet };
}

const SessionContext = createContext<Session | null>(null);

/**
 * Asks the wallet who is connected once for the whole page and shares the
 * answer. Before, every part asked on its own, so a buy form opened later
 * thought no wallet was connected until Lace answered it again.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useSessionState();
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** Who is connected (from SessionProvider). */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (session === null) throw new Error("useSession needs SessionProvider around the app");
  return session;
}

export type LedgerState =
  | { kind: "loading" }
  | { kind: "ready"; ledger: Ledger }
  /** Could not reach the chain; details are in the console. */
  | { kind: "failed" };

/** All grants and records, loaded once and again on `reload()`. */
export function useLedger(): { state: LedgerState; reload: () => void; round: number } {
  const [state, setState] = useState<LedgerState>({ kind: "loading" });
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((r) => r + 1), []);

  useEffect(() => {
    let current = true;
    // a reload keeps showing the current data (and any confirmation panel) until the new data arrives
    setState((s) => (s.kind === "ready" ? s : { kind: "loading" }));
    loadLedger()
      .then((ledger) => current && setState({ kind: "ready", ledger }))
      .catch((e: unknown) => {
        if (!current) return;
        if (e instanceof MissingSetting) {
          // No company configured yet: nothing to show.
          console.warn(`EquityLedger: ${e.message}`);
          setState({ kind: "ready", ledger: { employments: [], grants: [] } });
        } else {
          console.error("EquityLedger: could not load the grants", e);
          setState({ kind: "failed" });
        }
      });
    return () => {
      current = false;
    };
  }, [round]);

  return { state, reload, round };
}

/** SHARE tokens in the connected wallet, or null while unknown. Read again on each ledger `round`. */
export function useShares(session: Session, round: number): bigint | null {
  const [shares, setShares] = useState<bigint | null>(null);
  const keyHash = session.kind === "connected" ? session.keyHash : null;

  useEffect(() => {
    if (!keyHash) return;
    let current = true;
    // read from the chain, which is up to date as soon as a transaction is confirmed
    sharesOf(keyHash)
      .then((n) => current && setShares(n))
      .catch((e: unknown) => console.warn("EquityLedger: could not read the wallet's shares", e));
    return () => {
      current = false;
    };
  }, [keyHash, round]);

  return shares;
}
