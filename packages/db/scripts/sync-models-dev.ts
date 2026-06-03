/**
 * sync-models-dev.ts — author-time catalog spec alignment from models.dev.
 *
 * Fills the models.dev-aligned capability fields (contextWindow, maxOutputTokens,
 * supportsReasoning, supportsToolCall, supportsStructuredOutput) into the
 * code-defined catalog model files. The catalog stays the source of truth:
 * specs are written into LOCAL TS files and committed — never into the DB.
 *
 * Scope: TEXT models only. Those five fields are LLM concepts; image /
 * transcription / 3d models keep their hand-authored capability and are skipped
 * (their per-type spec design is a separate TODO).
 *
 * How a model opts in:
 *   - declare `modelsDevId: "providerId/modelId"` on the model (anchor to the
 *     FIRST-PARTY provider entry, e.g. "openai/gpt-5", "anthropic/claude-...")
 *   - include a marker region inside `capability`:
 *         // models.dev:start
 *         // models.dev:end
 *     The script replaces everything BETWEEN those two lines; hand-authored
 *     fields outside the region are never touched (no brace matching needed).
 *
 * Usage:
 *   pnpm --filter=@playkit/db catalog:sync-models-dev            # all text models w/ modelsDevId
 *   pnpm --filter=@playkit/db catalog:sync-models-dev openai/gpt-5   # one model
 *
 * Also rebuilds the model barrel (models/index.ts) from the directory listing.
 * (This is the only barrel rebuilt automatically; the providers barrel is
 * hand-maintained now that the legacy generate-catalog generator is removed.)
 *
 * No DB connection. Network fetch of https://models.dev/api.json only.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import {
  fetchModelsDevData,
  mapModelsDevModel,
  type ModelsDevData,
} from "../src/model-catalog/models-dev"

const REPO_ROOT = path.resolve(__dirname, "..")
const MODELS_DIR = path.join(REPO_ROOT, "src/model-catalog/models")
const BARREL_PATH = path.join(MODELS_DIR, "index.ts")

const START_MARKER = "// models.dev:start"
const END_MARKER = "// models.dev:end"

// --- file parsing (regex; catalog files are codegen-consistent) ------------
function parseField(src: string, key: string): string | null {
  const m = src.match(new RegExp(`${key}:\\s*"([^"]+)"`))
  return m ? m[1]! : null
}

interface ModelFile {
  filename: string // e.g. "gpt-5.ts"
  slug: string // e.g. "gpt-5"
  fullPath: string
  modelName: string
  modelType: string | null
  modelsDevId: string | null
}

function readModelFiles(): ModelFile[] {
  return fs
    .readdirSync(MODELS_DIR)
    .filter((f) => f.endsWith(".ts") && f !== "index.ts")
    .map((filename) => {
      const fullPath = path.join(MODELS_DIR, filename)
      const src = fs.readFileSync(fullPath, "utf8")
      return {
        filename,
        slug: filename.replace(/\.ts$/, ""),
        fullPath,
        modelName: parseField(src, "modelName") ?? filename.replace(/\.ts$/, ""),
        modelType: parseField(src, "modelType"),
        modelsDevId: parseField(src, "modelsDevId"),
      }
    })
}

// --- spec region rewrite ---------------------------------------------------
/** Build the field lines that go between the markers (omit null/false). */
function specLines(spec: {
  contextWindow: number | null
  maxOutputTokens: number | null
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
}): string[] {
  const lines: string[] = []
  if (spec.contextWindow != null) lines.push(`contextWindow: ${spec.contextWindow},`)
  if (spec.maxOutputTokens != null) lines.push(`maxOutputTokens: ${spec.maxOutputTokens},`)
  if (spec.supportsReasoning) lines.push(`supportsReasoning: true,`)
  if (spec.supportsToolCall) lines.push(`supportsToolCall: true,`)
  if (spec.supportsStructuredOutput) lines.push(`supportsStructuredOutput: true,`)
  return lines
}

/**
 * Replace the content between the markers. Returns the new source, or throws if
 * the markers are missing (the model declared modelsDevId but has no stub).
 */
function writeSpecRegion(src: string, lines: string[]): string {
  const regionRe = new RegExp(
    `([ \\t]*${START_MARKER}[^\\n]*\\n)([\\s\\S]*?)([ \\t]*${END_MARKER})`,
  )
  const match = src.match(regionRe)
  if (!match) {
    throw new Error(
      `missing '${START_MARKER}' / '${END_MARKER}' region inside capability — add the stub before syncing`,
    )
  }
  const startLine = match[1]!
  const endLine = match[3]!
  const indent = startLine.match(/^[ \t]*/)![0]
  const body = lines.map((l) => indent + l).join("\n")
  return src.replace(regionRe, startLine + (body ? body + "\n" : "") + endLine)
}

// --- barrel rebuild (models/index.ts) --------------------------------------
function identForId(id: string): string {
  let s = id.replace(/[^a-zA-Z0-9_]/g, "_")
  if (/^[0-9]/.test(s)) s = "_" + s
  return s
}
function modelFilenameSlug(modelName: string): string {
  return modelName.replace(/[^a-zA-Z0-9._-]/g, "-")
}

function rebuildBarrel(files: ModelFile[]): boolean {
  const sorted = [...files].sort((a, b) => a.modelName.localeCompare(b.modelName))
  const identCount = new Map<string, number>()
  const entries = sorted.map((f) => {
    const base = identForId(f.modelName)
    const n = identCount.get(base) ?? 0
    identCount.set(base, n + 1)
    return {
      ident: n === 0 ? base : `${base}_${n + 1}`,
      fileSlug: modelFilenameSlug(f.modelName),
    }
  })

  const importLines = entries
    .map((e) => `import ${e.ident} from "./${e.fileSlug}"`)
    .join("\n")
  const arrayLines = entries.map((e) => `  ${e.ident},`).join("\n")
  const block =
    `// generated:start\n` +
    `${importLines}\n` +
    `\n` +
    `export const ALL_MODELS: readonly CatalogModel[] = [\n` +
    `${arrayLines}\n` +
    `]\n` +
    `// generated:end`

  const existing = fs.readFileSync(BARREL_PATH, "utf8")
  const startIdx = existing.indexOf("// generated:start")
  const endIdx = existing.indexOf("// generated:end")
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    throw new Error(`barrel ${BARREL_PATH} missing generated:start / generated:end markers`)
  }
  const next =
    existing.slice(0, startIdx) + block + existing.slice(endIdx + "// generated:end".length)
  if (next !== existing) {
    fs.writeFileSync(BARREL_PATH, next, "utf8")
    return true
  }
  return false
}

// --- main ------------------------------------------------------------------
async function main(): Promise<void> {
  const arg = process.argv[2] // optional single modelsDevId filter
  const single = arg && !arg.startsWith("--") ? arg : null

  const files = readModelFiles()
  const data: ModelsDevData = await fetchModelsDevData()

  let synced = 0
  const skipped: string[] = []
  const missing: string[] = []

  for (const f of files) {
    if (single && f.modelsDevId !== single) continue
    if (!f.modelsDevId) {
      if (single) continue
      skipped.push(`${f.slug} (no modelsDevId)`)
      continue
    }
    if (f.modelType !== "text") {
      skipped.push(`${f.slug} (modelType=${f.modelType ?? "?"}, non-text)`)
      continue
    }

    const slash = f.modelsDevId.indexOf("/")
    const providerId = slash > 0 ? f.modelsDevId.slice(0, slash) : ""
    const modelId = slash > 0 ? f.modelsDevId.slice(slash + 1) : ""
    const upstream = data[providerId]?.models?.[modelId]
    if (!upstream) {
      missing.push(`${f.slug} → "${f.modelsDevId}" not found in models.dev`)
      continue
    }

    const mapped = mapModelsDevModel(providerId, data[providerId]!, upstream)
    const src = fs.readFileSync(f.fullPath, "utf8")
    const next = writeSpecRegion(src, specLines(mapped))
    if (next !== src) fs.writeFileSync(f.fullPath, next, "utf8")
    synced++
    console.log(
      `[sync-models-dev] ${f.slug} ← ${f.modelsDevId}: ctx=${mapped.contextWindow} out=${mapped.maxOutputTokens} reason=${mapped.supportsReasoning} tool=${mapped.supportsToolCall} struct=${mapped.supportsStructuredOutput}`,
    )
  }

  const barrelChanged = rebuildBarrel(files)

  console.log(
    `\n[sync-models-dev] synced=${synced} barrelChanged=${barrelChanged} skipped=${skipped.length} missing=${missing.length}`,
  )
  if (skipped.length) console.log("  skipped:\n   - " + skipped.join("\n   - "))
  if (missing.length) console.warn("  MISSING (fix the modelsDevId anchor):\n   - " + missing.join("\n   - "))
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[sync-models-dev] FAILED:", err)
    process.exit(1)
  })
