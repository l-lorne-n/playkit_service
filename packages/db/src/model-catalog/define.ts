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
  | "anthropic"
  | "google"
  | "openai-compatible"
  | "gateway"
  | "replicate"
  | "tripo"
  | "deepseek"
  | "minimax"

export type VariantKind = "voice_clone" | "fine_tune" | "lora" | "persona"

/**
 * `transcription` = speech-to-text (STT); `tts` = text-to-speech. The pair is
 * surfaced to users as two separate "STT" / "TTS" categories, but the STT value
 * stays `transcription` because it is a public contract (the SDK
 * `default-transcription-model` id, the `/v1/audio/transcriptions` route, and
 * historical `failover_events` rows all pin that literal).
 */
export type ModelType = "text" | "image" | "transcription" | "tts" | "3d"

export interface ProviderDefinition {
  /** Matches `provider_keys.provider` column value. */
  readonly id: string
  readonly displayName: string
  /**
   * Default SDK dispatch type for this provider. Optional: aggregator providers
   * (e.g. Jiekou/Highway) serve multiple protocols and carry no single sdkType —
   * each binding declares its own. Single-protocol providers (e.g. official
   * OpenAI, Replicate) set this so bindings don't need to repeat it.
   */
  readonly sdkType?: SdkType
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
  /**
   * Relative traffic share WITHIN the same `priority` tier (0..100). Pure
   * distribution / load-balancing — NOT a failover signal anymore.
   */
  readonly weight: number
  /**
   * Failover tier: 1 = primary, 2 = first backup, 3 = next, … (default 1).
   * Selection always exhausts the lowest tier with a usable binding before
   * escalating to the next. Decoupled from `weight` (which only distributes
   * traffic within a tier). Lets a backup carry a real weight instead of the
   * old "weight = 0 secretly means failover-only" overload.
   */
  readonly priority?: number
  readonly enabled: boolean
  /** Optional per-binding capability override (e.g. GPT-4o image-out via text API). */
  readonly isMultimodalTextModel?: boolean
  /**
   * Per-binding SDK type override. When set, overrides `provider.sdkType`.
   * Use this when one provider platform serves multiple protocols (e.g. Jiekou
   * provides both OpenAI-compatible and native Anthropic/Google endpoints under
   * the same key, so sdkType belongs on the binding, not the provider).
   */
  readonly sdkType?: SdkType
  /**
   * Per-binding base URL override. When set, overrides `provider.baseUrl`.
   * Enables a single provider (same key) to target different upstream endpoints.
   */
  readonly baseUrl?: string
  /**
   * Marks THE first-party / "official" binding for this model — the genuine
   * upstream vendor (e.g. Google for Gemini, OpenAI for GPT, Anthropic for
   * Claude). A model has at most one. It usually ships DISABLED (we serve via
   * aggregators by default); its purpose is to be the route a studio's own key
   * (BYOK) activates. When a request's studio has a BYOK key for this binding's
   * provider, the runtime serves this binding with the studio key instead of the
   * normal bindings. Non-BYOK traffic ignores it entirely.
   */
  readonly isOfficial?: boolean
}

export interface CatalogDisplay {
  readonly description: string
  readonly icon?: string
  readonly series?: string
  /** 1..5; 1=slowest (turtle), 2..5=lightning bolts. Matches existing schema. */
  readonly speed?: number
  /** Surfaces this model in the "推荐模型" section of the playground browser. */
  readonly isRecommended?: boolean
}

/** Subtitle timestamp granularities a TTS model can emit. */
export type SubtitleGranularity = "sentence" | "word" | "word_streaming"

/**
 * Size validation for image-output models.
 *  - `explicit` → caller may only request sizes in `allowedSizes`
 *  - `aspect`   → caller requests by aspect ratio, mapped to a concrete size via `aspectRatioMap`
 *  - `null`     → no size constraint
 *
 * Projection maps these to the legacy DB enum:
 *   null → 'free' ; explicit → 'enum' ; aspect → 'aspectRatio'.
 */
export interface ImageSizeValidation {
  readonly mode: "explicit" | "aspect" | null
  readonly aspectRatioMap?: Record<string, string>
  readonly allowedSizes?: readonly string[]
}

// ---------------------------------------------------------------------------
// Per-modelType capability shapes. Capability follows the model: each type may
// only declare its own fields. `CatalogModel` is discriminated on `modelType`
// (below), so TypeScript rejects e.g. `sizeValidation` on a text model or
// `contextWindow` on a TTS model at author time. The projection layer flattens
// whichever variant it gets into the denormalized template row shape — see
// `flattenCapability` in `projection.ts`.
// ---------------------------------------------------------------------------

/** Capability for text / LLM models. */
export interface TextCapability {
  readonly supportsImageInput?: boolean
  readonly maxInputImages?: number
  readonly supportsAudioInput?: boolean
  readonly maxInputAudios?: number
  // models.dev-aligned specs, synced by `pnpm catalog:sync-models-dev` from
  // models.dev/api.json (see scripts/sync-models-dev.ts).
  readonly contextWindow?: number
  readonly maxOutputTokens?: number
  readonly supportsReasoning?: boolean
  readonly supportsToolCall?: boolean
  readonly supportsStructuredOutput?: boolean
}

/** Capability for image-output models. */
export interface ImageCapability {
  /** Accepts image input (img2img). */
  readonly supportsImageInput?: boolean
  readonly maxInputImages?: number
  readonly sizeValidation?: ImageSizeValidation | null
}

/** Capability for TTS (text-to-speech) models. */
export interface TtsCapability {
  /** Whether the model can return word/sentence timestamp subtitles. */
  readonly supportsSubtitle?: boolean
  /**
   * Subtitle granularities the model supports. `word_streaming` is only usable
   * on a streaming request path; the serving endpoint may still reject it even
   * when the model lists it (model-truth vs serving-path split).
   */
  readonly supportsSubtitleGranularity?: readonly SubtitleGranularity[]
  /**
   * Whether the model interprets inline interjection / non-verbal tags
   * (e.g. `(laughs)`, `(breath)`). MiniMax supports these only on the 2.8
   * family, so this genuinely varies per model — unlike voice-mix / pronunciation
   * which are MiniMax-engine-wide and provider-gated instead.
   */
  readonly supportsInterjections?: boolean
}

/** Capability for transcription (STT) models. No tunable specs today. */
export type TranscriptionCapability = Record<string, never>

/** Capability for 3D-generation models. No tunable specs today. */
export type ThreeDCapability = Record<string, never>

/** Union of every model type's capability shape (discriminated via the owning model's `modelType`). */
export type CatalogCapability =
  | TextCapability
  | ImageCapability
  | TtsCapability
  | TranscriptionCapability
  | ThreeDCapability

export interface CatalogFailover {
  readonly enabled: boolean
  readonly maxAttempts: number
  readonly delayMs: number
}

/**
 * Fields shared by every model regardless of type. `modelType` + `capability`
 * are added per-variant by the `CatalogModel` union so the two stay in lockstep.
 */
export interface CatalogModelBase {
  readonly modelName: string
  /**
   * models.dev identity anchor, format `"providerId/modelId"` (e.g.
   * `"openai/gpt-5"`). Drives `pnpm catalog:sync-models-dev` spec alignment.
   * Set only on text models that exist in models.dev; omit otherwise. Anchor to
   * the FIRST-PARTY provider entry (anthropic/openai/google), not a reseller.
   */
  readonly modelsDevId?: string
  readonly display: CatalogDisplay
  /**
   * Model-level pricing = what the USER pays. Uniform across every provider
   * binding: a model has one set of parameters, served by interchangeable
   * suppliers; the supplier-side cost is irrelevant to the user. Initial value
   * comes from models.dev (`cost.input`/`output`, per Mtok), human-editable.
   */
  readonly pricing: CatalogPricing
  readonly failover: CatalogFailover
  /**
   * Variant forward-compat hook. Even if the model has no variants today,
   * generator authors must pass `{ kinds: [] }` explicitly — making variant
   * support a deliberate design decision, not an accident.
   */
  readonly variantSupport: { readonly kinds: readonly VariantKind[] }
  readonly providers: readonly CatalogBinding[]
}

/**
 * A catalog model. Discriminated on `modelType`: each variant pairs the type
 * with exactly the capability shape it's allowed to declare. Consumers that
 * read `capability` fields must narrow on `modelType` first (the projection
 * layer does this once in `flattenCapability`).
 */
export type CatalogModel =
  | (CatalogModelBase & { readonly modelType: "text"; readonly capability: TextCapability })
  | (CatalogModelBase & { readonly modelType: "image"; readonly capability: ImageCapability })
  | (CatalogModelBase & { readonly modelType: "tts"; readonly capability: TtsCapability })
  | (CatalogModelBase & {
      readonly modelType: "transcription"
      readonly capability: TranscriptionCapability
    })
  | (CatalogModelBase & { readonly modelType: "3d"; readonly capability: ThreeDCapability })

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
  "anthropic",
  "google",
  "gateway",
  "deepseek",
])

export function defineProvider(def: ProviderDefinition): ProviderDefinition {
  if (!PROVIDER_ID_RE.test(def.id)) {
    throw new Error(
      `defineProvider: invalid id '${def.id}' (kebab-lowercase only, must match ${PROVIDER_ID_RE})`,
    )
  }
  if (def.baseUrl === "") {
    if (!def.sdkType || !NATIVE_SDK_TYPES.has(def.sdkType)) {
      throw new Error(
        `defineProvider(${def.id}): baseUrl may be empty only for native SDK types (${[...NATIVE_SDK_TYPES].join(", ")}); got sdkType='${def.sdkType ?? "undefined"}'`,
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
    if (
      b.priority != null &&
      (!Number.isInteger(b.priority) || b.priority < 1)
    ) {
      throw new Error(
        `defineModel(${model.modelName}): binding '${b.provider}' priority ${b.priority} must be an integer >= 1`,
      )
    }
  }
  // At most one OFFICIAL (first-party) binding per model — it's the single route
  // a studio's BYOK key activates.
  const officialCount = model.providers.filter((b) => b.isOfficial).length
  if (officialCount > 1) {
    throw new Error(
      `defineModel(${model.modelName}): at most one official binding allowed, got ${officialCount}`,
    )
  }
  return Object.freeze({
    ...model,
    capability: Object.freeze({ ...model.capability }),
    display: Object.freeze({ ...model.display }),
    pricing: Object.freeze({ ...model.pricing }),
    failover: Object.freeze({ ...model.failover }),
    variantSupport: Object.freeze({
      kinds: Object.freeze([...model.variantSupport.kinds]),
    }) as { readonly kinds: readonly VariantKind[] },
    providers: Object.freeze(
      model.providers.map((b) => Object.freeze({ ...b })),
    ),
  }) as CatalogModel
}
