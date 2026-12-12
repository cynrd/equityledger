import type { TxStatus } from "../useTxAction";

/** One line under a form: in progress, the submitted tx hash, or the error. */
export function TxStatusLine({ status }: { status: TxStatus }) {
  switch (status.kind) {
    case "idle":
      return null;
    case "pending":
      return <p className="status muted" role="status">Waiting for your wallet...</p>;
    case "submitted":
      return <p className="status" role="status">Sent. Transaction <code>{status.txHash}</code></p>;
    case "failed":
      return <p className="status error" role="alert">{status.message}</p>;
  }
}
