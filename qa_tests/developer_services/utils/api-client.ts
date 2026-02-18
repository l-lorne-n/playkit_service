/**
 * SDK Test API Client
 * Encapsulates all API calls for testing
 */
import { getTestEnv, log } from '../config/env'

// ============================================
// Types
// ============================================

export interface ApiResponse<T = unknown> {
  ok: boolean
  status: number
  data: T
  headers: Headers
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>
}

export interface ChatCompletionResponse {
  id: string
  object: string
  created: number
  model: string
  choices: Array<{
    index: number
    message: {
      role: string
      content: string
      tool_calls?: Array<{
        id: string
        type: string
        function: {
          name: string
          arguments: string
        }
      }>
    }
    finish_reason: string
  }>
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

export interface ImageGenerationResponse {
  created: number
  data: Array<{
    b64_json: string
  }>
}

export interface TranscriptionResponse {
  text: string
  language?: string
  segments?: unknown[]
  durationInSeconds?: number
}

export interface ModelInfo {
  id: string
  name: string
  description: string
  provider: string
  type: string
  series: string
  icon: string
  pricing: {
    cny_per_call: number
    input_cost_per_mtok: number
    output_cost_per_mtok: number
    billing_mode: string
    billing_enabled: boolean
  }
  is_default: boolean
  is_recommended: boolean
  maps_to?: string
}

export interface ModelsResponse {
  models: ModelInfo[]
  by_type: Record<string, ModelInfo[]>
  count: number
}

export interface DeviceAuthInitResponse {
  session_id: string
  auth_url: string
  poll_interval: number
  expires_in: number
}

export interface DeviceAuthPollResponse {
  status?: 'pending' | 'authorized' | 'denied' | 'expired' | 'consumed'
  access_token?: string
  refresh_token?: string
  token_type?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

export interface ErrorResponse {
  error: {
    code: string
    message: string
    details?: unknown
    traceId: string
  }
}

// ============================================
// API Client Class
// ============================================

export class SDKTestClient {
  private baseUrl: string
  private gameId: string
  private token?: string

  constructor(baseUrl?: string, gameId?: string) {
    const env = getTestEnv()
    this.baseUrl = baseUrl || env.baseUrl
    this.gameId = gameId || env.gameId
  }

  /**
   * Set the authentication token
   */
  setToken(token: string): void {
    this.token = token
  }

  /**
   * Clear the authentication token
   */
  clearToken(): void {
    this.token = undefined
  }

  /**
   * Get current game ID
   */
  getGameId(): string {
    return this.gameId
  }

  /**
   * Make an HTTP request
   */
  private async request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
      headers?: Record<string, string>
      body?: unknown
      timeout?: number
      skipAuth?: boolean
    } = {}
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${path}`
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...options.headers
    }

    if (this.token && !options.skipAuth) {
      headers['Authorization'] = `Bearer ${this.token}`
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(
      () => controller.abort(),
      options.timeout || 120000
    )

    log(`${options.method || 'GET'} ${path}`)

    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      let data: T
      const contentType = response.headers.get('content-type')

      if (contentType?.includes('application/json')) {
        data = await response.json() as T
      } else {
        data = await response.text() as unknown as T
      }

      log(`Response: ${response.status}`, options.method === 'GET' ? '' : data)

      return {
        ok: response.ok,
        status: response.status,
        data,
        headers: response.headers
      }
    } catch (error) {
      clearTimeout(timeoutId)
      throw error
    }
  }

  // ============================================
  // Device Auth Endpoints
  // ============================================

  /**
   * Initiate device authorization flow
   */
  async initiateDeviceAuth(
    codeChallenge: string,
    options: {
      scope?: string
      gameId?: string
    } = {}
  ): Promise<ApiResponse<DeviceAuthInitResponse>> {
    return this.request('/api/device-auth/initiate', {
      method: 'POST',
      body: {
        game_id: options.gameId || this.gameId,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        scope: options.scope || 'player:play'
      },
      skipAuth: true
    })
  }

  /**
   * Poll device authorization status
   */
  async pollDeviceAuth(
    sessionId: string,
    codeVerifier: string
  ): Promise<ApiResponse<DeviceAuthPollResponse>> {
    const params = new URLSearchParams({
      session_id: sessionId,
      code_verifier: codeVerifier
    })
    return this.request(`/api/device-auth/poll?${params}`, {
      skipAuth: true
    })
  }

  /**
   * Get device auth session info
   */
  async getDeviceAuthSessionInfo(
    sessionId: string
  ): Promise<ApiResponse<{ status: string; game_name?: string }>> {
    return this.request(`/api/device-auth/session-info?session_id=${sessionId}`, {
      skipAuth: true
    })
  }

  // ============================================
  // Token Endpoints
  // ============================================

  /**
   * Refresh access token
   */
  async refreshToken(
    refreshToken: string
  ): Promise<ApiResponse<{
    access_token: string
    refresh_token: string
    token_type: string
    expires_in: number
  }>> {
    return this.request('/api/auth/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken },
      skipAuth: true
    })
  }

  // ============================================
  // AI Endpoints
  // ============================================

  /**
   * Get available models
   */
  async getModels(
    modelType?: 'text' | 'image' | '3d' | 'transcription'
  ): Promise<ApiResponse<ModelsResponse>> {
    const query = modelType ? `?model_type=${modelType}` : ''
    return this.request(`/ai/${this.gameId}/models${query}`)
  }

  /**
   * Chat completion v1
   */
  async chatV1(params: {
    model: string
    messages: ChatMessage[]
    stream?: boolean
    temperature?: number
    maxTokens?: number
    topP?: number
    stop?: string | string[]
    seed?: number
    presencePenalty?: number
    frequencyPenalty?: number
  }): Promise<ApiResponse<ChatCompletionResponse>> {
    return this.request(`/ai/${this.gameId}/v1/chat`, {
      method: 'POST',
      body: params,
      timeout: 120000
    })
  }

  /**
   * Chat completion v2 (enhanced with structured output, tools, thinking)
   */
  async chatV2(params: {
    model: string
    messages: ChatMessage[]
    stream?: boolean
    temperature?: number
    maxTokens?: number
    topP?: number
    stop?: string | string[]
    seed?: number
    presencePenalty?: number
    frequencyPenalty?: number
    // Structured output
    schema?: object
    output?: 'object' | 'array' | 'enum' | 'no-schema'
    schemaName?: string
    schemaDescription?: string
    enum?: string[]
    // Tool calling
    tools?: Array<{
      type: 'function'
      function: {
        name: string
        description: string
        parameters: object
      }
    }>
    tool_choice?: 'auto' | 'required' | 'none' | { type: 'function'; function: { name: string } }
    // Thinking
    thinking?: {
      enabled?: boolean
      budgetTokens?: number
    }
  }): Promise<ApiResponse<ChatCompletionResponse>> {
    return this.request(`/ai/${this.gameId}/v2/chat`, {
      method: 'POST',
      body: params,
      timeout: 180000 // Longer timeout for thinking
    })
  }

  /**
   * Generate image
   */
  async generateImage(params: {
    model: string
    prompt?: string
    images?: string[]
    mask?: string
    n?: number
    size?: string
    aspectRatio?: string
    seed?: number
    providerOptions?: object
  }): Promise<ApiResponse<ImageGenerationResponse>> {
    return this.request(`/ai/${this.gameId}/v1/image`, {
      method: 'POST',
      body: params,
      timeout: 180000
    })
  }

  /**
   * Transcribe audio
   */
  async transcribeAudio(params: {
    model: string
    audio: string // base64
    language?: string
    prompt?: string
    temperature?: number
    providerOptions?: object
  }): Promise<ApiResponse<TranscriptionResponse>> {
    return this.request(`/ai/${this.gameId}/v1/audio/transcriptions`, {
      method: 'POST',
      body: params,
      timeout: 120000
    })
  }

  /**
   * Generate structured object (deprecated, use chatV2)
   */
  async generateObject(params: {
    model: string
    prompt?: string
    messages?: ChatMessage[]
    schema: object
    output?: 'object' | 'array' | 'enum' | 'no-schema'
    schemaName?: string
    schemaDescription?: string
    enum?: string[]
    temperature?: number
    maxTokens?: number
    system?: string
  }): Promise<ApiResponse<unknown>> {
    return this.request(`/ai/${this.gameId}/v1/generateObject`, {
      method: 'POST',
      body: params,
      timeout: 120000
    })
  }

  // ============================================
  // Player Endpoints
  // ============================================

  /**
   * Get player credits
   */
  async getPlayerCredits(): Promise<ApiResponse<{ balance: number }>> {
    return this.request('/api/player/credits')
  }
}

// ============================================
// Factory Functions
// ============================================

/**
 * Create a new API client with default configuration
 */
export function createClient(): SDKTestClient {
  return new SDKTestClient()
}

/**
 * Create a client with developer token
 */
export function createDeveloperClient(): SDKTestClient {
  const env = getTestEnv()
  const client = new SDKTestClient()
  client.setToken(env.developerToken)
  return client
}

/**
 * Create a client with player token (if available)
 */
export function createPlayerClient(): SDKTestClient | null {
  const env = getTestEnv()
  if (!env.playerToken) {
    return null
  }
  const client = new SDKTestClient()
  client.setToken(env.playerToken)
  return client
}
