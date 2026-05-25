/**
 * Catalog literal-definition factories.
 *
 * These functions construct + freeze + validate a `ProviderDefinition` /
 * `CatalogModel` literal. They DO NOT register anything as a side effect —
 * registration is the registry's job (`registry.ts`). Keeping construction and
 * registration separate lets us build test fixtures and one-off catalogs
 * without contaminating the singleton index.
 */

export type SdkType =
  | "openai"
  | "google"
  | "openai-compatible"
  | "gateway"
  | "replicate"
  | "tripo"

export type VariantKind = "voice_clone" | "fine_tune" | "lora" | "persona"

export type ModelType = "text" | "image" | "transcription" | "3d"

export interface ProviderDefinition {
  /** Matches `provider_keys.provider` column value. */
  readonly id: string
  readonly displayName: string
  readonly sdkType: SdkType
  readonly baseUrl: string
  /** `providerId:keyName` for a specific key, or `providerId:*` for pool mode. */
  readonly keyRef: string
}

export interface CatalogPricing {
  /**
   * Token = price by input/output tokens; call = flat per-call; hybrid = both
   * (token cost AND a per-call surcharge). 'hybrid' exists in production data
   * for models that bill both ways simultaneously (e.g. claude via v36).
   */
  readonly billingMode: "token" | "call" | "hybrid"
  /** Decimal-string USD per call (used when `billingMode === 'call'`). */
  readonly usdCostPerCall: string
  /** Decimal-string USD per million input tokens. */
  readonly inputUsdPerMtok: string
  /** Decimal-string USD per million output tokens. */
  readonly outputUsdPerMtok: string
  readonly billingEnabled: boolean
}

export interface CatalogBinding {
  /** References `ProviderDefinition.id`; cross-validated by registry. */
  readonly provider: string
  /** Upstream model id sent to the provider (may differ from catalog modelName). */
  readonly correspondingModelName: string
  /** 0..100 inclusive — used by routing-table for weighted random selection. */
  readonly weight: number
  readonly enabled: boolean
  readonly pricing: CatalogPricing
  /** Optional per-binding capability override (e.g. GPT-4o image-out via text API). */
  readonly isMultimodalTextModel?: boolean
}

export interface CatalogDisplay {
  readonly description: string
  readonly icon?: string
  readonly series?: string
  /** 1..5; 1=slowest (turtle), 2..5=lightning bolts. Matches existing schema. */
  readonly speed?: number
}

export interface CatalogCapability {
  readonly supportsImageInput?: boolean
  readonly maxInputImages?: number
  readonly supportsAudioInput?: boolean
  readonly maxInputAudios?: number
  /**
   * Size validation for image-output models.
   *  - `explicit` → caller may only request sizes in `allowedSizes`
   *  - `aspect`   → caller requests by aspect ratio, mapped to a concrete size via `aspectRatioMap`
   *  - `null`     → no size constraint
   *
   * Projection maps these to the legacy DB enum:
   *   null → 'free' ; explicit → 'enum' ; aspect → 'aspectRatio'.
   */
  readonly sizeValidation?: {
    readonly mode: "explicit" | "aspect" | null
    readonly aspectRatioMap?: Record<string, string>
    readonly allowedSizes?: readonly string[]
  } | null
}

export interface CatalogFailover {
  readonly enabled: boolean
  readonly maxAttempts: number
  readonly delayMs: number
}

export interface CatalogModel {
  readonly modelName: string
  readonly modelType: ModelType
  readonly display: CatalogDisplay
  readonly capability: CatalogCapability
  readonly failover: CatalogFailover
  /**
   * Variant forward-compat hook. Even if the model has no variants today,
   * generator authors must pass `{ kinds: [] }` explicitly — making variant
   * support a deliberate design decision, not an accident.
   */
  readonly variantSupport: { readonly kinds: readonly VariantKind[] }
  readonly providers: readonly CatalogBinding[]
}

const PROVIDER_ID_RE = /^[a-z0-9][a-z0-9-]*$/
// modelName is more permissive: allows '.', '_', upper case (real model
// names in the wild use these, e.g. `Qwen2.5-VL`, `gpt-4o_mini`).
const MODEL_NAME_RE = /^[a-z0-9][a-z0-9-._]*$/i
// keyRef: either `provider:keyName` or `provider:*`
const KEY_REF_RE = /^[a-z0-9-]+:[*A-Za-z0-9_.-]+$/

/**
 * Native SDK providers carry their URL internal to the SDK and accept an empty
 * baseUrl (matches existing DB rows + the admin app's validator). All other
 * providers must give an http(s) URL.
 */
const NATIVE_SDK_TYPES: ReadonlySet<SdkType> = new Set([
  "openai",
  "google",
  "gateway",
])

export function defineProvider(def: ProviderDefinition): ProviderDefinition {
  if (!PROVIDER_ID_RE.test(def.id)) {
    throw new Error(
      `defineProvider: invalid id '${def.id}' (kebab-lowercase only, must match ${PROVIDER_ID_RE})`,
    )
  }
  if (def.baseUrl === "") {
    if (!NATIVE_SDK_TYPES.has(def.sdkType)) {
      throw new Error(
        `defineProvider(${def.id}): baseUrl may be empty only for native SDK types (${[...NATIVE_SDK_TYPES].join(", ")}); got sdkType='${def.sdkType}'`,
      )
    }
  } else if (!/^https?:\/\//.test(def.baseUrl)) {
    throw new Error(
      `defineProvider(${def.id}): baseUrl must be an http(s) URL or empty for native SDKs (got '${def.baseUrl}')`,
    )
  }
  if (!KEY_REF_RE.test(def.keyRef)) {
    throw new Error(
      `defineProvider(${def.id}): keyRef must be 'provider:name' or 'provider:*' (got '${def.keyRef}')`,
    )
  }
  return Object.freeze({ ...def })
}

export function defineModel(model: CatalogModel): CatalogModel {
  if (!MODEL_NAME_RE.test(model.modelName)) {
    throw new Error(
      `defineModel: invalid modelName '${model.modelName}' (must match ${MODEL_NAME_RE})`,
    )
  }
  if (model.providers.length === 0) {
    throw new Error(
      `defineModel(${model.modelName}): must have at least one provider binding`,
    )
  }
  const seen = new Set<string>()
  for (const b of model.providers) {
    if (seen.has(b.provider)) {
      throw new Error(
        `defineModel(${model.modelName}): duplicate binding for provider '${b.provider}'`,
      )
    }
    seen.add(b.provider)
    if (
      !Number.isFinite(b.weight) ||
      b.weight < 0 ||
      b.weight > 100
    ) {
      throw new Error(
        `defineModel(${model.modelName}): binding '${b.provider}' weight ${b.weight} out of range [0,100]`,
      )
    }
  }
  return Object.freeze({
    ...model,
    capability: Object.freeze({ ...model.capability }),
    display: Object.freeze({ ...model.display }),
    failover: Object.freeze({ ...model.failover }),
    variantSupport: Object.freeze({
      kinds: Object.freeze([...model.variantSupport.kinds]),
    }) as { readonly kinds: readonly VariantKind[] },
    providers: Object.freeze(
      model.providers.map((b) =>
        Object.freeze({ ...b, pricing: Object.freeze({ ...b.pricing }) }),
      ),
    ),
  }) as CatalogModel
}
