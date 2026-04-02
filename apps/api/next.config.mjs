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
    const authenticatorUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || "https://authenticator.playkit.ai"
    const microbackendUrl = process.env.NEXT_PUBLIC_MICROBACKEND_URL || "http://localhost:15604"

    return {
      // beforeFiles: checked before filesystem routes, used to forward auth to authenticator
      beforeFiles: [
        // Forward device-auth to authenticator
        { source: "/api/device-auth/:path*", destination: `${authenticatorUrl}/api/device-auth/:path*` },
        // Forward device auth (Unreal runtime paths) to authenticator
        { source: "/api/auth/device/:path*", destination: `${authenticatorUrl}/api/auth/device/:path*` },
        // Forward token refresh to authenticator
        { source: "/api/auth/refresh", destination: `${authenticatorUrl}/api/auth/refresh` },
        // Forward OAuth to authenticator
        { source: "/api/oauth/:path*", destination: `${authenticatorUrl}/api/oauth/:path*` },
        // URL flattening variants (without /api prefix) for the above
        { source: "/device-auth/:path*", destination: `${authenticatorUrl}/api/device-auth/:path*` },
        { source: "/oauth/:path*", destination: `${authenticatorUrl}/api/oauth/:path*` },
      ],
      // afterFiles: existing URL flattening for local routes
      afterFiles: [
        // Microbackend proxy
        { source: "/mb/:path*", destination: `${microbackendUrl}/api/microbackend/:path*` },
        // URL flattening: clean paths → /api/* routes (non-auth paths stay local)
        { source: "/auth/:path*", destination: "/api/auth/:path*" },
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
