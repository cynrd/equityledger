import { MOCK_WALLETS, type MockWallet } from "../mock";
import { useMockWallet } from "../session";

/** DEV ONLY (VITE_MOCK_DATA=1): pick whose fake wallet is "connected". */
export function MockBar() {
  const mock = useMockWallet();
  if (!mock) return null;
  return (
    <nav className="mock-bar" aria-label="Dev mock data: connected wallet">
      <span className="muted">Dev mock data, fake wallet:</span>
      {(Object.keys(MOCK_WALLETS) as MockWallet[]).map((w) => (
        <button
          key={w}
          type="button"
          className="pill"
          aria-pressed={mock.wallet === w}
          onClick={() => mock.setWallet(w)}
        >
          {MOCK_WALLETS[w].label}
        </button>
      ))}
    </nav>
  );
}
