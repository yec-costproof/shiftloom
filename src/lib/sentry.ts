import * as Sentry from "@sentry/react";

function initSentry(): boolean {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return false;
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    environment: import.meta.env.MODE,
  });
  return true;
}

/** Sentry only initializes when VITE_SENTRY_DSN is configured at build time. */
export const sentryEnabled = initSentry();
