import { build } from "esbuild"

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: "index.mjs",
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
  external: ["pg", "@vercel/functions"],
  alias: {
    // @playkit/db imports @sentry/nextjs directly — redirect to @sentry/node
    "@sentry/nextjs": "@sentry/node",
    // @playkit/db imports next/server (for `after()`) — stub it out
    "next/server": "./src/stubs/next-server.ts",
  },
})

console.log("✅ Built index.mjs")
