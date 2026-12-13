import { useEffect, useState, type FormEvent } from "react";

import { coinsPerUtxoSize, exercise, paymentFor, sharesDelivered } from "../chain";
import { companyName } from "../config";
import { useSession } from "../session";
import type { GrantWithRecord } from "../types";
import { formatAda, formatDateTime, formatInt, plural } from "../units";
import { useTxAction } from "../useTxAction";
import { Card } from "./ui";
import { TxDialog, type DialogStep } from "./TxDialog";

const BUY_STEPS: DialogStep[] = [
  { key: "preparing", label: "Preparing the transaction" },
  { key: "signing", label: "Approve in Lace" },
  { key: "confirming", label: "Recorded on the chain" },
  { key: "delivering", label: "Shares delivered to your wallet" },
];


/**
 * ADA kept aside when working out what the wallet can afford: the fee (about
 * 0.5 ADA) and the minimum ADA of the box that receives the SHARE tokens
 * (about 1.2 ADA), with room to spare.
 */
const RESERVE = 5_000_000n;

/** A typed quantity, kept between 1 and `max` (empty or invalid input counts as 1). */
function clamp(text: string, max: bigint): bigint {
  const n = /^\d+$/.test(text.trim()) ? BigInt(text.trim()) : 1n;
  return n < 1n ? 1n : n > max ? max : n;
}

/** The connected wallet's ADA in lovelace, or null while unknown (or in mock mode). */
function useWalletLovelace(): { lovelace: bigint | null; checking: boolean } {
  const session = useSession();
  const wallet = session.kind === "connected" ? session.wallet : null;
  const [lovelace, setLovelace] = useState<bigint | null>(null);
  useEffect(() => {
    setLovelace(null);
    if (!wallet) return;
    let current = true;
    wallet.mesh
      .getBalanceMesh()
      .then((assets) => {
        const ada = assets.filter((a) => a.unit === "lovelace").reduce((sum, a) => sum + BigInt(a.quantity), 0n);
        if (current) setLovelace(ada);
      })
      .catch((e: unknown) => console.warn("EquityLedger: could not read the wallet's balance", e));
    return () => {
      current = false;
    };
  }, [wallet]);
  return { lovelace, checking: wallet !== null && lovelace === null };
}

/**
 * "Buy options (exercise)": a number box and a slider, from 1 to what can be
 * bought now and the wallet can pay for; it starts at that maximum.
 */
export function ExerciseForm({ grant, max, onDone, embedded = false }: { grant: GrantWithRecord; max: bigint; onDone: () => void; embedded?: boolean }) {
  const { status, lastStage, submit, close, cancel, cancellable, busy } = useTxAction(onDone);
  const price = grant.box.grant.exercise_price;
  const { lovelace, checking } = useWalletLovelace();
  // min-ADA per byte, to show the same payment the transaction will make
  const [perByte, setPerByte] = useState<number | null>(null);
  useEffect(() => {
    coinsPerUtxoSize()
      .then(setPerByte)
      .catch((e: unknown) => console.warn("EquityLedger: could not read the network parameters", e));
  }, []);
  const payFor = (k: bigint) => (perByte === null ? k * price : paymentFor(grant, k, perByte));

  // what the wallet can pay for (unknown balance: no limit from it)
  const affordable =
    lovelace === null ? max : price === 0n ? max : lovelace > RESERVE ? (lovelace - RESERVE) / price : 0n;
  const limit = affordable < max ? affordable : max;

  // the box's text, so it can be cleared while typing; the quantity follows from it
  const [text, setText] = useState(String(max));
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched && limit > 0n) setText(String(limit));
  }, [limit, touched]);

  const nothingLeft = max === 0n;
  const canBuy = limit > 0n;
  const q = clamp(text, canBuy ? limit : 1n);
  const edit = (value: string) => {
    setTouched(true);
    setText(value);
  };

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canBuy) return;
    const n = q;
    submit(
      async (connectedWallet, onStage, signal) => {
        const wallet = connectedWallet();
        const txHash = await exercise(wallet, { grant, quantity: n }, onStage, signal);
        // the purchase is final; check on the chain that the shares reached your address
        onStage("delivering");
        // the box may also hold shares bought before (merged with the change): at least n
        const delivered = await sharesDelivered(txHash, wallet.keyHash);
        if (delivered < n) throw new Error(`The purchase is on the chain, but only ${delivered} of ${n} shares reached your address. Transaction: ${txHash}`);
        return txHash;
      },
      () => ({
        title: "Purchase confirmed",
        message:
          `You bought ${plural(n, "option")} for ${formatAda(payFor(n))} ADA on ${formatDateTime(BigInt(Date.now()))}. ` +
          `The ${plural(n, "SHARE token")} reached your wallet's address on the chain; Lace may take a minute to show them.`,
      }),
    );
  }

  const body = (
    <>
      <form className="buy" onSubmit={onSubmit}>
        <div className="field grow">
          <label htmlFor={`qty-${grant.box.seal}`}>How many options (up to {formatInt(max)} vested)</label>
          <div className="qty">
            <input
              id={`qty-${grant.box.seal}`}
              type="number"
              inputMode="numeric"
              min={1}
              max={Number(limit)}
              step={1}
              value={text}
              disabled={!canBuy || busy}
              onChange={(e) => edit(e.target.value)}
              onBlur={() => setText(String(q))}
            />
            <input
              type="range"
              min={1}
              max={Number(canBuy ? limit : 1n)}
              value={Number(q)}
              disabled={!canBuy || busy}
              aria-label="How many options"
              aria-valuetext={plural(q, "option")}
              onChange={(e) => edit(e.target.value)}
            />
          </div>
          {nothingLeft && <p className="muted">Nothing left to buy from this grant.</p>}
          {!nothingLeft && checking && <p className="muted">Checking your wallet's balance...</p>}
          {!nothingLeft && lovelace !== null && (
            <p className="muted">
              Your wallet has {formatAda(lovelace, "down")} ADA:{" "}
              {canBuy
                ? `enough for up to ${plural(limit, "option")} at ${formatAda(price)} ADA each, keeping ${formatAda(RESERVE)} ADA aside for the network fee and the minimum ADA that must stay with your new shares (unused ADA stays in your wallet).`
                : `not enough for 1 option at ${formatAda(price)} ADA, plus about ${formatAda(RESERVE)} ADA for the fee and the shares' box.`}
            </p>
          )}
        </div>
        <p className="buy-summary">
          You pay <strong>{formatAda(payFor(q))} ADA</strong> to {companyName()} and
          receive <strong>{plural(q, "share")}</strong>, in one transaction.
          {payFor(q) > q * price &&
            ` The price is ${formatAda(q * price)} ADA; a payment must hold at least ${formatAda(payFor(q))} ADA (the network's minimum), so that is what you pay.`}
        </p>
        <button type="submit" className="primary" disabled={!canBuy || busy || checking}>
          Buy {plural(q, "option")}
        </button>
      </form>
      <p className="muted">Lace will ask you to sign. Nobody at {companyName()} has to approve it.</p>
      <TxDialog title={`Buying ${plural(q, "option")} for ${formatAda(payFor(q))} ADA`} status={status} lastStage={lastStage} onClose={close} onCancel={cancel} cancellable={cancellable} steps={BUY_STEPS} />
    </>
  );
  // plain JSX, not a wrapper component made here: that would rebuild the form on every keystroke
  return embedded ? <div className="buy-embedded">{body}</div> : <Card title="Buy options (exercise)">{body}</Card>;
}
