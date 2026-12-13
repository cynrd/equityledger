import { CardanoWallet } from "@meshsdk/react";


export type Theme = "dark" | "light";

export function Header({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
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
        <ConnectButton theme={theme} />
      </div>
    </header>
  );
}

export function ConnectButton({ theme }: { theme: Theme }) {
  return <CardanoWallet label="Connect wallet" isDark={theme === "dark"} />;
}
