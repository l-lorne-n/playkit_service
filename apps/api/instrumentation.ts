import * as Sentry from "@sentry/nextjs"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Step 1: Initialize Sentry with skipOpenTelemetrySetup
    await import("./sentry.server.config")
    const sentryClient = Sentry.getClient()

    // Step 2: Set up shared TracerProvider with all SpanProcessors
    const { NodeTracerProvider } = await import("@opentelemetry/sdk-trace-node")
    const { SentryPropagator, SentrySampler, SentrySpanProcessor } = await import("@sentry/opentelemetry")
    const { SentryContextManager } = await import("@sentry/node")
    const { LangfuseSpanProcessor } = await import("@langfuse/otel")
    const { PlayKitSpanProcessor } = await import("@playkit/observe")

    const provider = new NodeTracerProvider({
      sampler: sentryClient ? new SentrySampler(sentryClient) : undefined,
      spanProcessors: [
        new SentrySpanProcessor(),      // → Sentry (error + performance tracing)
        new LangfuseSpanProcessor({
          // Vercel Fluid Compute can freeze the function before a batched flush.
          // Immediate mode pushes each span as it ends to avoid data loss on
          // image/transcribe/3D paths that don't run chat-handler's forceFlush.
          exportMode: "immediate",
          // Auto-fill env/release from Vercel system env vars if not set explicitly.
          // VERCEL_ENV is "production" | "preview" | "development" on Vercel;
          // VERCEL_GIT_COMMIT_SHA is the current deploy's commit SHA.
          environment: process.env.LANGFUSE_TRACING_ENVIRONMENT || process.env.VERCEL_ENV,
          release: process.env.LANGFUSE_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,
        }),
        new PlayKitSpanProcessor(),     // → PlayStatus (health metrics)
      ],
    })

    provider.register({
      propagator: new SentryPropagator(),
      contextManager: new SentryContextManager(),
    })
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config")
  }
}

export const onRequestError = Sentry.captureRequestError
