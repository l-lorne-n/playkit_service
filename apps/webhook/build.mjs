import { build } from "esbuild"

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: "index.mjs",
  banner: {
    // Some CJS packages need require() — create it for ESM context
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
})

console.log("✅ Built index.mjs")
