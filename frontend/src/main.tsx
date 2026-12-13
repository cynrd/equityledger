import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MeshProvider } from "@meshsdk/react";

import "@meshsdk/react/styles.css";
import "./styles.css";
import { App } from "./App";
import { mockData } from "./config";
import { MockSessionProvider, SessionProvider } from "./session";

// DEV ONLY: with VITE_MOCK_DATA=1, fake wallets and data replace Lace and the chain.
const Session = ({ children }: { children: ReactNode }) =>
  mockData() ? <MockSessionProvider>{children}</MockSessionProvider> : <>{children}</>;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MeshProvider>
      <Session>
        <SessionProvider>
          <App />
        </SessionProvider>
      </Session>
    </MeshProvider>
  </StrictMode>,
);
