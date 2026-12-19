import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import * as Sentry from "@sentry/react";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/dm-sans/index.css";
import "./index.css";
import App from "./App";
import { sentryEnabled } from "./lib/sentry";

const convexUrl =
  import.meta.env.VITE_CONVEX_URL ?? "https://confident-mongoose-95.convex.cloud";
const convex = new ConvexReactClient(convexUrl);

if (sentryEnabled) {
  console.info("[ShiftLoom] Sentry error monitoring is enabled.");
}

function CrashFallback() {
  return (
    <div className="boot">
      <div className="boot-card">
        <span className="boot-kicker">ShiftLoom</span>
        <h1 className="boot-title">Something snapped in the loom.</h1>
        <p className="boot-text">
          The board hit an unexpected error. Reload to reconnect to the live rota.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => window.location.reload()}
        >
          Reload the board
        </button>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<CrashFallback />}>
      <ConvexProvider client={convex}>
        <App />
      </ConvexProvider>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
