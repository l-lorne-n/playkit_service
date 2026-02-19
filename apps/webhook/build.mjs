import { build } from "esbuild"

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: "index.mjs",
  // Externalize npm packages (available in node_modules at runtime)
  // but NOT @playkit/* workspace packages (they export raw .ts)
  external: [
    "hono",
    "stripe",
    "svix",
    "@clerk/backend",
    "@sentry/node",
    "@sentry/core",
    "drizzle-orm",
    "postgres",
    "ioredis",
    "crypto",
  ],
})

console.log("✅ Built index.mjs")
