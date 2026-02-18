/**
 * Global test setup
 */
import { beforeAll, afterAll } from 'vitest'
import { loadTestEnv, log } from './env'

beforeAll(() => {
  try {
    const env = loadTestEnv()
    console.log('[TEST] Environment loaded successfully')
    console.log(`[TEST] Target: ${env.baseUrl}`)
    console.log(`[TEST] Game ID: ${env.gameId}`)
    console.log(`[TEST] Text Model: ${env.textModel}`)
    console.log(`[TEST] Image Model: ${env.imageModel}`)
  } catch (error) {
    console.error('[TEST] Failed to load environment:', error)
    throw error
  }
})

afterAll(() => {
  log('All tests completed')
})
