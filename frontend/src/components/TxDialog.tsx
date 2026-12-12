import { useEffect, useRef, useState } from "react";

import type { DialogStage, TxStatus } from "../useTxAction";

const explorer = (txHash: string) => `https://preprod.cardanoscan.io/transaction/${txHash}`;

export type DialogStep = { key: DialogStage | "done"; label: string };

/** The steps of a transaction whose result needs no further wait. */
export const BASIC_STEPS: DialogStep[] = [
  { key: "preparing", label: "Preparing the transaction" },
  { key: "signing", label: "Approve in Lace" },
  { key: "confirming", label: "Waiting for the block" },
  { key: "done", label: "Confirmed" },
];

/** The transaction ID with a button that copies it. */
function TxId({ txHash }: { txHash: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="tx-id">
      <code>{txHash}</code>
      <button
        type="button"
        className="secondary"
        onClick={() =>
          navigator.clipboard.writeText(txHash).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/**
 * A dialog over the page from the click until the user closes it: the steps
 * of the transaction, then the result. It can be closed only once finished
 * (confirmed or failed); `lastStage` says where a failure happened.
 */
export function TxDialog({
  title,
  status,
  lastStage,
  onClose,
  onCancel,
  cancellable = false,
  steps = BASIC_STEPS,
}: {
  title: string;
  status: TxStatus;
  lastStage: DialogStage;
  onClose: () => void;
  /** Stops before sending; offered only while `cancellable` (before the transaction is sent). */
  onCancel?: () => void;
  cancellable?: boolean;
  steps?: DialogStep[];
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const finished = status.kind === "confirmed" || status.kind === "failed";

  useEffect(() => {
    if (finished) closeRef.current?.focus();
  }, [finished]);

  if (status.kind === "idle") return null;

  const current = status.kind === "pending" ? status.stage : lastStage;
  const currentIndex = steps.findIndex((s) => s.key === current);

  return (
    <div className="dialog-backdrop">
      <div
        className="dialog card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-dialog-title"
        onKeyDown={(e) => {
          if (e.key === "Escape" && finished) onClose();
        }}
      >
        <h2 id="tx-dialog-title">{title}</h2>
        <ol className="steps">
          {steps.map((step, i) => {
            const state =
              status.kind === "confirmed" || i < currentIndex
                ? "done"
                : i === currentIndex
                  ? status.kind === "failed"
                    ? "failed"
                    : "current"
                  : "todo";
            return (
              <li key={step.key} className={`step step-${state}`} aria-current={state === "current" ? "step" : undefined}>
                <span className="step-number" aria-hidden="true">{i + 1}</span>
                <span className="step-label">{step.label}</span>
                <span className="step-state">
                  {state === "done" ? "done" : state === "current" ? "in progress" : state === "failed" ? "failed" : ""}
                </span>
              </li>
            );
          })}
        </ol>

        <div role="status" aria-live="polite">
          {status.kind === "pending" && status.stage === "signing" && (
            <p className="muted">Lace has opened a window: check the details there and approve.</p>
          )}
          {status.kind === "pending" && status.stage === "confirming" && (
            <p className="muted">Waiting for the next block: usually 20 to 60 seconds, sometimes a few minutes.</p>
          )}
          {status.kind === "pending" && status.stage === "delivering" && (
            <p className="muted">The purchase is on the chain. Checking that the shares reached your address...</p>
          )}
          {status.kind === "confirmed" && (
            <div className="tx-success">
              <p className="tx-success-title">{status.success.title}</p>
              <p>{status.success.message}</p>
              <p className="muted">Transaction ID (keep it: it is your proof on the chain)</p>
              <TxId txHash={status.txHash} />
              <p className="status">
                <a href={explorer(status.txHash)} target="_blank" rel="noreferrer">
                  View the transaction on Cardanoscan
                </a>
              </p>
            </div>
          )}
        </div>
        {status.kind === "failed" && (
          <div role="alert" className="panel">
            <p className="status error">{status.message}</p>
            <p className="muted">
              Nothing was charged: a refused transaction costs no fee. If you just made another transaction,
              wait a minute for your wallet to catch up, close this, and try again.
            </p>
            {status.details && (
              <details>
                <summary>Technical details</summary>
                <pre className="tx-details">{status.details}</pre>
              </details>
            )}
          </div>
        )}

        <div className="dialog-actions">
          {finished ? (
            <button ref={closeRef} type="button" className="primary" onClick={onClose}>
              Close
            </button>
          ) : cancellable && onCancel ? (
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel (nothing has been sent yet)
            </button>
          ) : (
            <p className="muted">It can no longer be cancelled. You can close this window when it finishes.</p>
          )}
        </div>
      </div>
    </div>
  );
}
