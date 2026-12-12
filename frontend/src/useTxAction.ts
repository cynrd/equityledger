import { useState } from "react";

import type { TxHash, Wallet } from "./chain";
import { useSession } from "./session";

export type TxStatus =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "submitted"; txHash: TxHash }
  | { kind: "failed"; message: string };

/**
 * Runs one transaction action and tracks its outcome for display. `run` gets
 * a function returning the connected wallet (it throws when none is), so a
 * form can check its input first and report that before asking for a wallet.
 */
export function useTxAction(onSubmitted?: () => void) {
  const session = useSession();
  const [status, setStatus] = useState<TxStatus>({ kind: "idle" });

  const connectedWallet = (): Wallet => {
    if (session.kind !== "connected") throw new Error("Connect your wallet first.");
    // Dev mock mode has no real wallet: never send anything.
    if (!session.wallet) throw new Error("Mock data: nothing was sent.");
    return session.wallet;
  };

  async function submit(run: (connectedWallet: () => Wallet) => Promise<TxHash>) {
    setStatus({ kind: "pending" });
    try {
      setStatus({ kind: "submitted", txHash: await run(connectedWallet) });
      onSubmitted?.();
    } catch (e) {
      setStatus({ kind: "failed", message: e instanceof Error ? e.message : String(e) });
    }
  }

  return { status, submit };
}
