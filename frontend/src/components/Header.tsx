import { CardanoWallet } from "@meshsdk/react";

import { MOCK_WALLETS } from "../mock";
import { useMockWallet } from "../session";

export type Theme = "dark" | "light";

export function Header({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const mock = useMockWallet();
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-name">EquityLedger</span>
        <span className="muted">Stock options that vest by rules, not by trust</span>
      </div>
      <div className="header-actions">
        <span className="chip">Preprod test network</span>
        <button type="button" className="secondary" onClick={onToggleTheme}>
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </button>
        {mock
          ? <span className="chip">Mock wallet: {MOCK_WALLETS[mock.wallet].label}</span>
          : <ConnectButton theme={theme} />}
      </div>
    </header>
  );
}

export function ConnectButton({ theme }: { theme: Theme }) {
  return <CardanoWallet label="Connect wallet" isDark={theme === "dark"} />;
}
