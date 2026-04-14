import { withSentryConfig } from "@sentry/nextjs";
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@playkit/db", "@playkit/auth", "@playkit/common"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async rewrites() {
    const authenticatorUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL
    const microbackendUrl = process.env.NEXT_PUBLIC_MICROBACKEND_URL || "http://localhost:15604"

    // IMPORTANT history: a prior change externalized /api/device-auth/*, /api/auth/device/*,
    // /api/auth/refresh and /api/oauth/* to `${NEXT_PUBLIC_AUTHENTICATOR_URL}` and silently
    // fell back to the hard-coded host `authenticator.playkit.ai`. When that host has no
    // Vercel alias / DNS record, Edge rewrite fails DNS lookup before any lambda runs and
    // returns 502 DNS_HOSTNAME_NOT_FOUND with zero application logs.
    //
    // Rules now:
    // 1. device-auth / auth/device / auth/refresh HAVE full local handlers under
    //    apps/api/app/api/... — those stay local. No cross-domain rewrite required,
    //    so they can never fail DNS.
    // 2. /api/oauth/* has NO local handler and MUST be proxied. It is only registered
    //    when NEXT_PUBLIC_AUTHENTICATOR_URL is explicitly set. If it's not set we log
    //    and skip registration instead of pointing at a ghost domain.

    const externalAuthRewrites = []
    if (authenticatorUrl) {
      externalAuthRewrites.push(
        { source: "/api/oauth/:path*", destination: `${authenticatorUrl}/api/oauth/:path*` },
        { source: "/oauth/:path*",     destination: `${authenticatorUrl}/api/oauth/:path*` },
      )
    } else {
      // Surface the misconfig in build logs — quiet failure is exactly how we ended up
      // with the DNS_HOSTNAME_NOT_FOUND 502s.
      console.warn(
        "[next.config] NEXT_PUBLIC_AUTHENTICATOR_URL is not set — /api/oauth/* will NOT be proxied. " +
        "Set this env var on the api deployment to the authenticator (account app) origin."
      )
    }

    return {
      beforeFiles: externalAuthRewrites,
      afterFiles: [
        // Microbackend proxy
        { source: "/mb/:path*", destination: `${microbackendUrl}/api/microbackend/:path*` },
        // URL flattening: clean paths → /api/* routes — all resolved locally
        { source: "/auth/:path*", destination: "/api/auth/:path*" },
        { source: "/device-auth/:path*", destination: "/api/device-auth/:path*" },
        { source: "/config", destination: "/api/config" },
        { source: "/cron/:path*", destination: "/api/cron/:path*" },
        { source: "/external/:path*", destination: "/api/external/:path*" },
        { source: "/external-auth/:path*", destination: "/api/external-auth/:path*" },
        { source: "/geolocation", destination: "/api/geolocation" },
        { source: "/health", destination: "/api/health" },
        { source: "/openapi", destination: "/api/openapi" },
        { source: "/reachability", destination: "/api/reachability" },
        { source: "/recharge/:path*", destination: "/api/recharge/:path*" },
        { source: "/sdk/:path*", destination: "/api/sdk/:path*" },
        { source: "/service/:path*", destination: "/api/service/:path*" },
        { source: "/steam/:path*", destination: "/api/steam/:path*" },
      ],
    }
  },
}

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "playkit-ai",

  project: "playkit-api",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
