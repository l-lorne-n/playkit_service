import { gateway, createGateway } from "ai"
import type { GatewayConfig, GatewayProviderOptions } from "./types"

/**
 * Creates a gateway provider instance with authentication fallback
 * Priority: Vercel OIDC (automatic on Vercel) -> API Key -> Error
 *
 * @param config - Gateway configuration options
 * @returns Gateway provider instance
 */
export function createGatewayProvider(config: GatewayConfig = {}) {
  // On Vercel deployments, use automatic OIDC authentication
  if (process.env.VERCEL && config.useOidc !== false) {
    return gateway
  }

  // Fallback to API key authentication
  const apiKey = config.apiKey || process.env.AI_GATEWAY_API_KEY
  if (!apiKey) {
    throw new Error(
      "AI Gateway requires either Vercel OIDC (deploy to Vercel) or AI_GATEWAY_API_KEY environment variable"
    )
  }

  return createGateway({ apiKey })
}

/**
 * Creates a gateway chat/text model
 * Model format: creator/model-name (e.g., "openai/gpt-5", "anthropic/claude-sonnet-4")
 *
 * @param modelId - Model identifier in creator/model-name format
 * @param apiKey - Optional API key for authentication
 * @param options - Optional gateway provider options for routing
 */
export function createGatewayChatModel(
  modelId: string,
  apiKey?: string,
  _options?: GatewayProviderOptions
) {
  const gw = createGatewayProvider({ apiKey })
  // Note: AI SDK v6 gateway.languageModel only accepts modelId
  return gw.languageModel(modelId)
}

/**
 * Creates a gateway image model
 *
 * @param modelId - Model identifier in creator/model-name format
 * @param apiKey - Optional API key for authentication
 * @param options - Optional gateway provider options
 */
export function createGatewayImageModel(
  modelId: string,
  apiKey?: string,
  _options?: GatewayProviderOptions
) {
  const gw = createGatewayProvider({ apiKey })
  // Note: AI SDK v6 gateway.imageModel only accepts modelId
  return gw.imageModel(modelId)
}

/**
 * Discovers available models from the gateway
 * Useful for dynamic model listing
 */
export async function discoverGatewayModels() {
  const gw = createGatewayProvider({})

  if ("getAvailableModels" in gw) {
    return await (gw as any).getAvailableModels()
  }

  throw new Error("getAvailableModels not available on this gateway instance")
}

/**
 * Gets credit balance and usage information
 */
export async function getGatewayCredits() {
  const gw = createGatewayProvider({})

  if ("getCredits" in gw) {
    return await (gw as any).getCredits()
  }

  throw new Error("getCredits not available on this gateway instance")
}

/**
 * Checks if gateway authentication is available
 */
export function isGatewayAvailable(): boolean {
  return !!(process.env.VERCEL || process.env.AI_GATEWAY_API_KEY)
}
