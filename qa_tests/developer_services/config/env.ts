/**
 * Environment configuration loader for tests
 */
import { config } from 'dotenv'
import { resolve } from 'path'

// Load .env file from qa-tests directory
config({ path: resolve(__dirname, '../.env') })

export interface TestEnv {
  baseUrl: string
  gameId: string
  developerToken: string
  playerToken?: string
  refreshToken?: string
  textModel: string
  imageModel: string
  transcriptionModel: string
  verbose: boolean
  skipManualAuth: boolean
}

function getEnvOrThrow(key: string): string {
  const value = process.env[key]
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

function getEnvOrDefault(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue
}

function getEnvBool(key: string, defaultValue: boolean): boolean {
  const value = process.env[key]
  if (!value) return defaultValue
  return value.toLowerCase() === 'true'
}

export function loadTestEnv(): TestEnv {
  return {
    baseUrl: getEnvOrThrow('TEST_BASE_URL'),
    gameId: getEnvOrThrow('TEST_GAME_ID'),
    developerToken: getEnvOrThrow('TEST_DEVELOPER_TOKEN'),
    playerToken: process.env.TEST_PLAYER_TOKEN || undefined,
    refreshToken: process.env.TEST_REFRESH_TOKEN || undefined,
    textModel: getEnvOrDefault('TEST_TEXT_MODEL', 'gpt-4o-mini'),
    imageModel: getEnvOrDefault('TEST_IMAGE_MODEL', 'gpt-image-1'),
    transcriptionModel: getEnvOrDefault('TEST_TRANSCRIPTION_MODEL', 'whisper-large'),
    verbose: getEnvBool('TEST_VERBOSE', false),
    skipManualAuth: getEnvBool('TEST_SKIP_MANUAL_AUTH', false)
  }
}

// Singleton instance
let _env: TestEnv | null = null

export function getTestEnv(): TestEnv {
  if (!_env) {
    _env = loadTestEnv()
  }
  return _env
}

// Log helper
export function log(message: string, ...args: unknown[]): void {
  const env = getTestEnv()
  if (env.verbose) {
    console.log(`[TEST] ${message}`, ...args)
  }
}
