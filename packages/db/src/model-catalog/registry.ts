/**
 * Catalog registry — builds in-memory indexes from `ALL_PROVIDERS` + `ALL_MODELS`
 * and runs cross-reference validation. Failures throw at module load on
 * purpose: a malformed catalog must surface during build/typecheck, never at
 * request time.
 *
 * `buildRegistry()` is exposed so tests can construct an isolated index over
 * fake fixtures. The file-level singleton just calls it once with the real
 * barrels and reads from the returned index.
 */
import type {
  CatalogBinding,
  CatalogModel,
  ProviderDefinition,
} from "./define"
import { ALL_MODELS } from "./models"
import { ALL_PROVIDERS } from "./providers"
import { codeToUuid, makeBindingCode } from "./namespace"

export { ALL_MODELS, ALL_PROVIDERS }

export interface ResolvedBinding {
  readonly model: CatalogModel
  readonly binding: CatalogBinding
  /** Catalog binding code, e.g. `gpt-4o@openai`. */
  readonly code: string
  /** uuidv5 derived from `code`; matches `platform_model_templates.id`. */
  readonly anchorUuid: string
  readonly provider: ProviderDefinition
}

export interface RegistryIndex {
  readonly providerById: ReadonlyMap<string, ProviderDefinition>
  readonly modelByName: ReadonlyMap<string, CatalogModel>
  readonly bindingByCode: ReadonlyMap<string, ResolvedBinding>
  readonly bindingByAnchorUuid: ReadonlyMap<string, ResolvedBinding>
  readonly bindingsByModel: ReadonlyMap<string, readonly ResolvedBinding[]>
  readonly allResolvedBindings: readonly ResolvedBinding[]
}

/**
 * Pure builder. Throws on:
 *  - duplicate provider id
 *  - duplicate model name
 *  - binding referencing an unknown provider
 *  - duplicate `(modelName, providerId)` binding code
 */
export function buildRegistry(
  providers: readonly ProviderDefinition[],
  models: readonly CatalogModel[],
): RegistryIndex {
  const providerById = new Map<string, ProviderDefinition>()
  const modelByName = new Map<string, CatalogModel>()
  const bindingByCode = new Map<string, ResolvedBinding>()
  const bindingByAnchorUuid = new Map<string, ResolvedBinding>()
  const bindingsByModel = new Map<string, ResolvedBinding[]>()
  const allResolvedBindings: ResolvedBinding[] = []

  for (const p of providers) {
    if (providerById.has(p.id)) {
      throw new Error(`catalog: duplicate provider id '${p.id}'`)
    }
    providerById.set(p.id, p)
  }

  for (const m of models) {
    if (modelByName.has(m.modelName)) {
      throw new Error(`catalog: duplicate modelName '${m.modelName}'`)
    }
    modelByName.set(m.modelName, m)

    const list: ResolvedBinding[] = []
    for (const b of m.providers) {
      const provider = providerById.get(b.provider)
      if (!provider) {
        throw new Error(
          `catalog: model '${m.modelName}' binding refers to unknown provider '${b.provider}'`,
        )
      }
      const code = makeBindingCode(m.modelName, b.provider)
      if (bindingByCode.has(code)) {
        // Cannot happen given defineModel dedups within a model and modelName is
        // unique — but check anyway to be defensive against direct construction.
        throw new Error(`catalog: duplicate binding code '${code}'`)
      }
      const anchorUuid = codeToUuid(code)
      const resolved: ResolvedBinding = {
        model: m,
        binding: b,
        code,
        anchorUuid,
        provider,
      }
      bindingByCode.set(code, resolved)
      bindingByAnchorUuid.set(anchorUuid, resolved)
      list.push(resolved)
      allResolvedBindings.push(resolved)
    }
    bindingsByModel.set(m.modelName, list)
  }

  return {
    providerById,
    modelByName,
    bindingByCode,
    bindingByAnchorUuid,
    bindingsByModel,
    allResolvedBindings,
  }
}

// ---------------------------------------------------------------------------
// Singleton over the real catalog barrels. Tests should call `buildRegistry()`
// directly with fixtures rather than depending on this singleton.
// ---------------------------------------------------------------------------
const _registry = buildRegistry(ALL_PROVIDERS, ALL_MODELS)

export function getProviderById(id: string): ProviderDefinition | undefined {
  return _registry.providerById.get(id)
}

export function getModelByName(name: string): CatalogModel | undefined {
  return _registry.modelByName.get(name)
}

export function getBindingByCode(code: string): ResolvedBinding | undefined {
  return _registry.bindingByCode.get(code)
}

export function getBindingByAnchorUuid(
  uuid: string,
): ResolvedBinding | undefined {
  return _registry.bindingByAnchorUuid.get(uuid)
}

export function getBindingsByModel(
  name: string,
): readonly ResolvedBinding[] {
  return _registry.bindingsByModel.get(name) ?? []
}

export function listAllResolvedBindings(): readonly ResolvedBinding[] {
  return _registry.allResolvedBindings
}

/** Test/diagnostic only: snapshot of every resolved provider. */
export function listAllProviders(): readonly ProviderDefinition[] {
  return [..._registry.providerById.values()]
}

/** Test/diagnostic only: snapshot of every resolved model. */
export function listAllModels(): readonly CatalogModel[] {
  return [..._registry.modelByName.values()]
}
