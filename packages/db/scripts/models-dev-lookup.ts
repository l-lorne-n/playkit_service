/**
 * models-dev-lookup.ts — resolve the TRUTH for a model from models.dev.
 *
 * models.dev (https://models.dev/api.json) is the single source of truth. Its
 * Model ID — `<providerId>/<modelId>` — IS the identifier the AI SDK / Vercel
 * AI Gateway uses. So one lookup gives you everything you need to author a
 * catalog model WITHOUT guessing:
 *
 *   - `<providerId>/<modelId>` → use verbatim as
 *        • a gateway binding's `correspondingModelName` (it's the AI SDK id), and
 *        • the catalog model's `modelsDevId` (the spec source).
 *   - real specs: context / output limits, token cost, modalities, reasoning /
 *     tool-call / structured-output support.
 *
 * ALWAYS look a model up here before adding/editing it in the catalog. Never
 * invent an id (that's how we shipped an unverified `deepseek/deepseek-v4-*`).
 *
 * Usage:
 *   pnpm --filter=@playkit/db catalog:lookup deepseek               # fuzzy, all providers
 *   pnpm --filter=@playkit/db catalog:lookup deepseek-reasoner      # by model id / name
 *   pnpm --filter=@playkit/db catalog:lookup --provider deepseek    # every model of a provider
 *
 * No DB. Network fetch of models.dev/api.json only.
 */
import {
  fetchModelsDevData,
  mapModelsDevModel,
  type ModelsDevData,
} from "../src/model-catalog/models-dev"

interface Hit {
  providerId: string
  modelId: string
}

function search(
  data: ModelsDevData,
  query: string,
  providerFilter: string | null,
): { exact: Hit[]; substr: Hit[] } {
  const q = query.toLowerCase().trim()
  const providers: ModelsDevData = providerFilter
    ? ({ [providerFilter]: data[providerFilter] } as ModelsDevData)
    : data
  const exact: Hit[] = []
  const substr: Hit[] = []
  for (const [providerId, provider] of Object.entries(providers)) {
    if (!provider?.models) continue
    for (const [modelId, model] of Object.entries(provider.models)) {
      const idLc = modelId.toLowerCase()
      const nameLc = (model.name ?? "").toLowerCase()
      if (!q) {
        substr.push({ providerId, modelId })
      } else if (idLc === q || nameLc === q) {
        exact.push({ providerId, modelId })
      } else if (idLc.includes(q) || nameLc.includes(q)) {
        substr.push({ providerId, modelId })
      }
    }
  }
  return { exact, substr }
}

function printHit(data: ModelsDevData, h: Hit): void {
  const provider = data[h.providerId]!
  const m = mapModelsDevModel(h.providerId, provider, provider.models[h.modelId]!)
  // The bold line IS the AI SDK id == gateway correspondingModelName == modelsDevId.
  console.log(`  ${h.providerId}/${h.modelId}`)
  console.log(
    `      name=${m.name}  in=[${m.modalities.input.join(",")}] out=[${m.modalities.output.join(",")}]`,
  )
  console.log(
    `      ctx=${m.contextWindow} out=${m.maxOutputTokens} reason=${m.supportsReasoning} tool=${m.supportsToolCall} struct=${m.supportsStructuredOutput}`,
  )
  console.log(
    `      cost in=$${m.inputCostPerMtok}/Mtok out=$${m.outputCostPerMtok}/Mtok`,
  )
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  let providerFilter: string | null = null
  const terms: string[] = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--provider") providerFilter = argv[++i] ?? null
    else terms.push(argv[i]!)
  }
  const query = terms.join(" ")

  if (!query && !providerFilter) {
    console.error(
      "usage: catalog:lookup <model-name-or-id> [--provider <providerId>]",
    )
    process.exit(1)
  }

  const data = await fetchModelsDevData()
  const { exact, substr } = search(data, query, providerFilter)

  if (exact.length === 0 && substr.length === 0) {
    console.log(
      `no models.dev match for "${query}"${providerFilter ? ` in provider '${providerFilter}'` : ""}`,
    )
    return
  }

  if (exact.length > 0) {
    console.log(`EXACT match (${exact.length}):\n`)
    for (const h of exact) printHit(data, h)
    return
  }

  const shown = substr.slice(0, 40)
  console.log(`matches (${substr.length}${substr.length > shown.length ? `, showing ${shown.length}` : ""}):\n`)
  for (const h of shown) printHit(data, h)
  if (substr.length > shown.length) {
    console.log(`\n  … +${substr.length - shown.length} more — narrow the query or use --provider`)
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[models-dev-lookup] FAILED:", err)
    process.exit(1)
  })
