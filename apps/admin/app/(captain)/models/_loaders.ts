import "server-only"
import {
  ALL_MODELS,
  ALL_PROVIDERS,
  makeBindingCode,
  readAllDisplay,
  readBindingOverridesBulk,
  readModelOverridesBulk,
} from "@playkit/db/model-catalog"
import type {
  BindingRowVM,
  ModelRowVM,
  ModelsPageData,
  ProviderRefVM,
} from "./_types"

/**
 * Catalog-driven loader.
 *
 * Source of truth = `ALL_MODELS` / `ALL_PROVIDERS` from
 * `@playkit/db/model-catalog`. We overlay:
 *   - Redis binding/model overrides (kill switch + weight + failover tuning)
 *   - `model_display` rows (marketing knobs keyed by code or modelName)
 *
 * Three IO operations run in parallel; downstream rendering is pure.
 */
export async function loadModelsPage(): Promise<ModelsPageData> {
  const bindingCodes: string[] = []
  for (const m of ALL_MODELS) {
    for (const b of m.providers) {
      bindingCodes.push(makeBindingCode(m.modelName, b.provider))
    }
  }
  const modelNames = ALL_MODELS.map((m) => m.modelName)

  const [bindingOverrides, modelOverrides, displayMap] = await Promise.all([
    readBindingOverridesBulk(bindingCodes),
    readModelOverridesBulk(modelNames),
    readAllDisplay(),
  ])

  const providerById = new Map<string, ProviderRefVM>()
  const keyRefById = new Map<string, string>()
  for (const p of ALL_PROVIDERS) {
    providerById.set(p.id, {
      id: p.id,
      displayName: p.displayName,
      sdkType: p.sdkType,
      baseUrl: p.baseUrl,
    })
    keyRefById.set(p.id, p.keyRef)
  }

  const models: ModelRowVM[] = ALL_MODELS.map((m): ModelRowVM => {
    const modelDisplay = displayMap.get(m.modelName) ?? null
    const modelDisplayScoped =
      modelDisplay && modelDisplay.scope === "model" ? modelDisplay : null

    const bindings: BindingRowVM[] = m.providers.map((b): BindingRowVM => {
      const code = makeBindingCode(m.modelName, b.provider)
      const provider = providerById.get(b.provider)
      const bindingDisplay = displayMap.get(code) ?? null
      const bindingDisplayScoped =
        bindingDisplay && bindingDisplay.scope === "binding"
          ? bindingDisplay
          : null

      return {
        code,
        modelName: m.modelName,
        provider: b.provider,
        providerName: provider?.displayName ?? b.provider,
        correspondingModelName: b.correspondingModelName,
        defaultWeight: b.weight,
        defaultEnabled: b.enabled,
        // Pricing is MODEL-level now (uniform across providers); surfaced per
        // binding row for the existing admin VM shape. TODO(admin): move pricing
        // display to the model level.
        pricing: {
          billingMode: m.pricing.billingMode,
          usdCostPerCall: m.pricing.usdCostPerCall,
          inputUsdPerMtok: m.pricing.inputUsdPerMtok,
          outputUsdPerMtok: m.pricing.outputUsdPerMtok,
          billingEnabled: m.pricing.billingEnabled,
        },
        keyRef: keyRefById.get(b.provider) ?? "",
        baseUrl: provider?.baseUrl ?? "",
        override: bindingOverrides.get(code) ?? {},
        display: bindingDisplayScoped,
      }
    })

    return {
      modelName: m.modelName,
      modelType: m.modelType,
      description: m.display.description,
      icon: m.display.icon ?? null,
      series: m.display.series ?? null,
      speed: m.display.speed ?? null,
      failoverDefault: {
        enabled: m.failover.enabled,
        maxAttempts: m.failover.maxAttempts,
        delayMs: m.failover.delayMs,
      },
      variantKinds: m.variantSupport.kinds,
      override: modelOverrides.get(m.modelName) ?? {},
      display: modelDisplayScoped,
      bindings,
    }
  })

  // Stable ordering: by display_order then modelName.
  models.sort((a, b) => {
    const ao = a.display?.display_order ?? 0
    const bo = b.display?.display_order ?? 0
    if (ao !== bo) return ao - bo
    return a.modelName.localeCompare(b.modelName)
  })

  const providers: ProviderRefVM[] = Array.from(providerById.values())

  return { models, providers }
}
