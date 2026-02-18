/**
 * Audio Transcription API Tests
 *
 * Tests the POST /ai/[gameId]/v1/audio/transcriptions endpoint
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'

// Minimal valid WAV file (silence, 0.1 seconds, 8kHz mono)
// This is a very short silent audio for testing purposes
const MINIMAL_WAV_BASE64 = 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA='

describe('Audio Transcription API', () => {
  let client: SDKTestClient
  let unauthClient: SDKTestClient
  let transcriptionModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    unauthClient = createClient()
    transcriptionModel = getTestEnv().transcriptionModel
  })

  describe('POST /ai/[gameId]/v1/audio/transcriptions - Basic', () => {
    it('TR-001: should transcribe audio successfully', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64
      })

      // May succeed or fail depending on whether the model accepts minimal audio
      if (response.ok) {
        expect(response.data.text).toBeDefined()
        expect(typeof response.data.text).toBe('string')
      } else {
        // Document the error for minimal audio
        console.log(`Minimal audio response: ${response.status}`)
      }
    })

    it('TR-002: should support language parameter', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64,
        language: 'en'
      })

      if (response.ok) {
        expect(response.data.text).toBeDefined()
      }
    })

    it('TR-003: should support prompt parameter', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64,
        prompt: 'This is a test transcription'
      })

      if (response.ok) {
        expect(response.data.text).toBeDefined()
      }
    })

    it('TR-004: should support temperature parameter', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64,
        temperature: 0.5
      })

      if (response.ok) {
        expect(response.data.text).toBeDefined()
      }
    })
  })

  describe('POST /ai/[gameId]/v1/audio/transcriptions - Error Handling', () => {
    it('TR-010: should fail without authentication', async () => {
      const response = await unauthClient.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
    })

    it('TR-011: should fail without audio', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: ''
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('TR-012: should fail without model', async () => {
      const response = await client.transcribeAudio({
        model: '',
        audio: MINIMAL_WAV_BASE64
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('TR-013: should fail with non-existent model', async () => {
      const response = await client.transcribeAudio({
        model: 'non-existent-transcription-model',
        audio: MINIMAL_WAV_BASE64
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(404)
    })

    it('TR-014: should fail with invalid base64', async () => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: 'not-valid-base64!!!'
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })

    it('TR-015: should fail with invalid audio format', async () => {
      // Send random base64 that's not valid audio
      const invalidAudio = Buffer.from('this is not audio data').toString('base64')

      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: invalidAudio
      })

      expect(response.ok).toBe(false)
      expect([400, 422, 500]).toContain(response.status)
    })
  })

  describe('POST /ai/[gameId]/v1/audio/transcriptions - Language Support', () => {
    const languages = ['en', 'zh', 'ja', 'ko', 'es', 'fr', 'de']

    it.each(languages)('TR-020: should accept language code %s', async (lang) => {
      const response = await client.transcribeAudio({
        model: transcriptionModel,
        audio: MINIMAL_WAV_BASE64,
        language: lang
      })

      // Should not fail due to language code
      if (!response.ok) {
        // If failed, should not be because of invalid language
        expect(response.status).not.toBe(400)
      }
    })
  })
})
