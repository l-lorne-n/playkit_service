/**
 * Test fixtures - shared test data
 */

// ============================================
// Message Formats
// ============================================
export const VALID_MESSAGES = {
  simple: [
    { role: 'user' as const, content: 'Hello' }
  ],
  withSystem: [
    { role: 'system' as const, content: 'You are a helpful assistant.' },
    { role: 'user' as const, content: 'Hello' }
  ],
  conversation: [
    { role: 'user' as const, content: 'My name is Alice' },
    { role: 'assistant' as const, content: 'Nice to meet you, Alice!' },
    { role: 'user' as const, content: 'What is my name?' }
  ],
  shortResponse: [
    { role: 'user' as const, content: 'Reply with only the word "OK"' }
  ]
}

// ============================================
// Structured Output Schemas
// ============================================
export const TEST_SCHEMAS = {
  simple: {
    type: 'object' as const,
    properties: {
      name: { type: 'string' },
      age: { type: 'number' }
    },
    required: ['name', 'age']
  },
  nested: {
    type: 'object' as const,
    properties: {
      user: {
        type: 'object',
        properties: {
          firstName: { type: 'string' },
          lastName: { type: 'string' }
        },
        required: ['firstName', 'lastName']
      },
      scores: {
        type: 'array',
        items: { type: 'number' }
      }
    },
    required: ['user', 'scores']
  },
  arrayItem: {
    type: 'object' as const,
    properties: {
      item: { type: 'string' },
      quantity: { type: 'number' }
    },
    required: ['item', 'quantity']
  },
  enumValues: ['red', 'green', 'blue'] as const
}

// ============================================
// Tool Calling Definitions
// ============================================
export const TEST_TOOLS = {
  getWeather: {
    type: 'function' as const,
    function: {
      name: 'getWeather',
      description: 'Get the current weather for a city',
      parameters: {
        type: 'object',
        properties: {
          city: { type: 'string', description: 'City name' },
          unit: { type: 'string', enum: ['celsius', 'fahrenheit'] }
        },
        required: ['city']
      }
    }
  },
  calculateSum: {
    type: 'function' as const,
    function: {
      name: 'calculateSum',
      description: 'Calculate the sum of numbers',
      parameters: {
        type: 'object',
        properties: {
          numbers: {
            type: 'array',
            items: { type: 'number' },
            description: 'Array of numbers to sum'
          }
        },
        required: ['numbers']
      }
    }
  },
  searchDatabase: {
    type: 'function' as const,
    function: {
      name: 'searchDatabase',
      description: 'Search for records in database',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          limit: { type: 'number', description: 'Max results' }
        },
        required: ['query']
      }
    }
  }
}

// ============================================
// Error Codes (from lib/error-codes.ts)
// ============================================
export const ERROR_CODES = {
  // Auth errors
  AUTH_MISSING_HEADER: 'AUTH_MISSING_HEADER',
  AUTH_INVALID_TOKEN: 'AUTH_INVALID_TOKEN',
  AUTH_TOKEN_GAME_MISMATCH: 'AUTH_TOKEN_GAME_MISMATCH',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',

  // Game errors
  GAME_NOT_FOUND: 'GAME_NOT_FOUND',
  GAME_SUSPENDED: 'GAME_SUSPENDED',
  INVALID_GAME_ID: 'INVALID_GAME_ID',

  // Model errors
  MODEL_NOT_FOUND: 'MODEL_NOT_FOUND',
  MODEL_NOT_AVAILABLE: 'MODEL_NOT_AVAILABLE',
  MODEL_RESOLUTION_LOOP: 'MODEL_RESOLUTION_LOOP',

  // Request errors
  MISSING_PARAMS: 'MISSING_PARAMS',
  INCOMPATIBLE_PARAMETERS: 'INCOMPATIBLE_PARAMETERS',
  VALIDATION_ERROR: 'VALIDATION_ERROR',

  // Billing errors
  PLAYER_INSUFFICIENT_CREDIT: 'PLAYER_INSUFFICIENT_CREDIT',

  // Moderation errors
  MODERATION_FLAGGED: 'MODERATION_FLAGGED',
  OUTPUT_MODERATION_FLAGGED: 'OUTPUT_MODERATION_FLAGGED',

  // Device auth errors
  DEVICE_AUTH_PENDING: 'authorization_pending',
  DEVICE_AUTH_SLOW_DOWN: 'slow_down',
  DEVICE_AUTH_EXPIRED: 'expired_token',
  DEVICE_AUTH_DENIED: 'access_denied',
  DEVICE_AUTH_INVALID_GRANT: 'invalid_grant'
}

// ============================================
// Image Generation Parameters
// ============================================
export const IMAGE_PARAMS = {
  sizes: ['1024x1024', '512x512', '1792x1024', '1024x1792'],
  aspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
  validN: [1, 2, 3, 4]
}

// ============================================
// Chat Parameters
// ============================================
export const CHAT_PARAMS = {
  temperatures: [0, 0.5, 1, 1.5, 2],
  maxTokens: [50, 100, 500, 1000],
  topP: [0.1, 0.5, 0.9, 1],
  presencePenalty: [-2, 0, 2],
  frequencyPenalty: [-2, 0, 2]
}

// ============================================
// Thinking Configuration
// ============================================
export const THINKING_PARAMS = {
  budgetTokens: [1024, 2048, 5000, 10000, 20000]
}
