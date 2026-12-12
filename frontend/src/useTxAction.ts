import { useRef, useState } from "react";

import { Cancelled, type Stage, type TxHash, type Wallet } from "./chain";
import { useSession } from "./session";

/** The messages of an error's causes, innermost last (Mesh wraps the node's answer). */
function causes(e: unknown): string {
  const lines: string[] = [];
  let c: unknown = e instanceof Error ? e.cause : undefined;
  for (let depth = 0; c !== undefined && c !== null && depth < 6; depth++) {
    lines.push(c instanceof Error ? c.message : typeof c === "string" ? c : JSON.stringify(c, null, 1));
    c = c instanceof Error ? c.cause : undefined;
  }
  return lines.join("\n").slice(0, 4000);
}

/** Every step a dialog can show (the chain functions report signing and confirming). */
export type DialogStage = "preparing" | Stage | "delivering";

/** What the user sees once the transaction is on chain. */
export type Success = { title: string; message: string };

export type TxStatus =
  | { kind: "idle" }
  /** From the click until the block confirms it. */
  | { kind: "pending"; stage: DialogStage }
  | { kind: "confirmed"; txHash: TxHash; success: Success }
  /** `details`: the chain of causes (e.g. the node's reason), for the curious and for bug reports. */
  | { kind: "failed"; message: string; details: string };

/**
 * Runs one transaction action and tracks its progress for TxDialog. `run`
 * gets a function returning the connected wallet (it throws when none is), so
 * a form can check its input first and report that before asking for a
 * wallet, and `onStage` to pass to the chain function. The dialog stays until
 * `close()`; the data is reloaded as soon as the transaction is confirmed.
 */
export function useTxAction(onConfirmed?: () => void) {
  const session = useSession();
  const [status, setStatus] = useState<TxStatus>({ kind: "idle" });
  const [lastStage, setLastStage] = useState<DialogStage>("preparing");
  const running = useRef<AbortController | null>(null);

  const connectedWallet = (): Wallet => {
    if (session.kind !== "connected") throw new Error("Connect your wallet first.");
    // Dev mock mode has no real wallet: never send anything.
    if (!session.wallet) throw new Error("Mock data: nothing was sent.");
    return session.wallet;
  };

  async function submit(
    run: (connectedWallet: () => Wallet, onStage: (stage: DialogStage) => void, signal: AbortSignal) => Promise<TxHash>,
    success: Success | ((txHash: TxHash) => Success),
  ) {
    const controller = new AbortController();
    running.current = controller;
    const mine = () => running.current === controller && !controller.signal.aborted;
    setLastStage("preparing");
    setStatus({ kind: "pending", stage: "preparing" });
    try {
      const txHash = await run(
        connectedWallet,
        (stage) => {
          if (!mine()) return;
          setLastStage(stage);
          setStatus({ kind: "pending", stage });
        },
        controller.signal,
      );
      if (!mine()) return;
      setStatus({ kind: "confirmed", txHash, success: typeof success === "function" ? success(txHash) : success });
      onConfirmed?.();
    } catch (e) {
      if (!mine() || e instanceof Cancelled) return;
      console.error("EquityLedger: the transaction failed", e);
      setStatus({ kind: "failed", message: e instanceof Error ? e.message : String(e), details: causes(e) });
    }
  }

  const close = () => setStatus({ kind: "idle" });

  /** Stop before sending (preparing or waiting for the signature): nothing is sent. */
  const cancel = () => {
    running.current?.abort();
    running.current = null;
    setStatus({ kind: "idle" });
  };

  const cancellable = status.kind === "pending" && (status.stage === "preparing" || status.stage === "signing");

  return { status, lastStage, submit, close, cancel, cancellable, busy: status.kind !== "idle" };
}
