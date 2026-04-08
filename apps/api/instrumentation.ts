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
        new LangfuseSpanProcessor(),    // → Langfuse (AI traces, prompt eval)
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
