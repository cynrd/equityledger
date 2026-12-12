import { useEffect, useState } from "react";

import { CompanyView } from "./components/CompanyView";
import { EmployeeView } from "./components/EmployeeView";
import { ConnectButton, Header, type Theme } from "./components/Header";
import { MockBar } from "./components/MockBar";
import { EmptyState } from "./components/ui";
import { companyName, mockData } from "./config";
import { useLedger, useSession, useShares } from "./session";

// Dark by default. In dev mock mode `?theme=light` starts in light mode (for screenshots).
const initialTheme = (): Theme =>
  mockData() && new URLSearchParams(location.search).get("theme") === "light" ? "light" : "dark";

export function App() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <>
      <Header theme={theme} onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")} />
      <MockBar />
      <main>
        <Content theme={theme} />
      </main>
    </>
  );
}

/** The connected wallet decides the view: the company's key sees the company view. */
function Content({ theme }: { theme: Theme }) {
  const session = useSession();
  const { state, reload, round } = useLedger();
  const shares = useShares(session, round);
  const now = BigInt(Date.now());

  if (session.kind === "disconnected") {
    return (
      <section className="card connect">
        <h1>See your stock options</h1>
        <p className="muted">
          Connect your wallet. If {companyName()} gave you options, you will see how many have vested
          and, after you leave, buy them yourself.
        </p>
        <ConnectButton theme={theme} />
      </section>
    );
  }

  if (state.kind === "loading") return <p className="muted" role="status">Loading...</p>;
  if (state.kind === "failed") {
    return (
      <EmptyState title="Could not load the grants">
        The test network did not answer. Please try again in a moment.
      </EmptyState>
    );
  }

  return session.role === "company"
    ? <CompanyView ledger={state.ledger} now={now} reload={reload} />
    : <EmployeeView ledger={state.ledger} keyHash={session.keyHash} shares={shares} now={now} reload={reload} />;
}
