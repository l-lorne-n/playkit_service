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

    // Langfuse 实例若位于 Cloudflare Access 之后，导出 trace 的请求需带 service-token 头。
    // 复用与 ClickHouse 相同的做法；env 值 trim 以免粘贴空白导致 403。
    const cfAccessId = process.env.LANGFUSE_CF_ACCESS_CLIENT_ID?.trim()
    const cfAccessSecret = process.env.LANGFUSE_CF_ACCESS_CLIENT_SECRET?.trim()
    const langfuseAdditionalHeaders =
      cfAccessId && cfAccessSecret
        ? {
            "CF-Access-Client-Id": cfAccessId,
            "CF-Access-Client-Secret": cfAccessSecret,
          }
        : undefined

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
          // Cloudflare Access service-token 头（仅在配置了凭据时附加）。
          ...(langfuseAdditionalHeaders
            ? { additionalHeaders: langfuseAdditionalHeaders }
            : {}),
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
