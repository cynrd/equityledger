import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MeshProvider } from "@meshsdk/react";

import "@meshsdk/react/styles.css";
import "./styles.css";
import { App } from "./App";
import { SessionProvider } from "./session";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MeshProvider>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MeshProvider>
  </StrictMode>,
);
