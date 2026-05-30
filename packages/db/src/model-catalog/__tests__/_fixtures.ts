/**
 * Shared test fixtures for catalog unit tests.
 *
 * Kept under `__tests__/` (underscore prefix) so it's clearly a private helper
 * rather than a real provider/model file. Real catalog data files MUST live
 * directly under `providers/` and `models/`.
 */
import {
  defineModel,
  defineProvider,
  type CatalogModel,
  type ProviderDefinition,
} from "../define"

export const fakeOpenAi: ProviderDefinition = defineProvider({
  id: "fake-openai",
  displayName: "Fake OpenAI",
  sdkType: "openai",
  baseUrl: "https://api.fake-openai.test/v1",
  keyRef: "fake-openai:*",
})

export const fakeGoogle: ProviderDefinition = defineProvider({
  id: "fake-google",
  displayName: "Fake Google",
  sdkType: "google",
  baseUrl: "https://api.fake-google.test/v1",
  keyRef: "fake-google:primary",
})

export const fakeGptModel: CatalogModel = defineModel({
  modelName: "fake-gpt-mini",
  modelType: "text",
  modelsDevId: "fake-openai/gpt-4o-mini",
  display: {
    description: "Fake test text model",
    icon: "robot",
    series: "fake",
    speed: 4,
  },
  capability: {
    supportsImageInput: true,
    maxInputImages: 4,
    supportsAudioInput: false,
    sizeValidation: null,
    // models.dev-aligned specs (normally written by catalog:sync-models-dev)
    contextWindow: 128000,
    maxOutputTokens: 16384,
    supportsReasoning: true,
    supportsToolCall: true,
    supportsStructuredOutput: true,
  },
  pricing: {
    billingMode: "token",
    usdCostPerCall: "0",
    inputUsdPerMtok: "0.15",
    outputUsdPerMtok: "0.6",
    billingEnabled: true,
  },
  failover: { enabled: true, maxAttempts: 3, delayMs: 500 },
  variantSupport: { kinds: [] },
  providers: [
    {
      provider: "fake-openai",
      correspondingModelName: "gpt-4o-mini",
      weight: 100,
      enabled: true,
    },
    {
      provider: "fake-google",
      correspondingModelName: "gemini-1.5-flash",
      weight: 50,
      enabled: true,
    },
  ],
})

export const fakeImageModel: CatalogModel = defineModel({
  modelName: "fake-image-v1",
  modelType: "image",
  display: {
    description: "Fake image generator",
    speed: 2,
  },
  capability: {
    sizeValidation: {
      mode: "aspect",
      aspectRatioMap: { "1:1": "1024x1024", "16:9": "1792x1024" },
    },
  },
  pricing: {
    billingMode: "call",
    usdCostPerCall: "0.04",
    inputUsdPerMtok: "0",
    outputUsdPerMtok: "0",
    billingEnabled: true,
  },
  failover: { enabled: false, maxAttempts: 1, delayMs: 0 },
  variantSupport: { kinds: [] },
  providers: [
    {
      provider: "fake-openai",
      correspondingModelName: "dall-e-3",
      weight: 100,
      enabled: true,
    },
  ],
})
