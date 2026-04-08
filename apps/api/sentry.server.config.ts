// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://4ac815267c0713f9a8f9b7c5cdf78e70@o4510411750768640.ingest.us.sentry.io/4510905632817152",

  // Disable Sentry's automatic OTEL setup — we manage TracerProvider ourselves
  // to support Langfuse + PlayKit SpanProcessors alongside Sentry
  skipOpenTelemetrySetup: true,

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,

  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: true,
});
