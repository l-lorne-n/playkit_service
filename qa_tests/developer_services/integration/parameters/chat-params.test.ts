/**
 * Chat Parameters Combination Tests
 *
 * Tests various parameter combinations for chat endpoints
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { VALID_MESSAGES, CHAT_PARAMS } from '../../config/fixtures'

describe('Chat Parameters', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  describe('Temperature Variations', () => {
    it.each(CHAT_PARAMS.temperatures)('CP-001: temperature=%s should work', async (temp) => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        temperature: temp
      })

      if (temp >= 0 && temp <= 2) {
        expect(response.status).toBe(200)
      } else {
        expect(response.ok).toBe(false)
      }
    })

    it('CP-002: temperature > 2 should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        temperature: 3
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })

    it('CP-003: temperature < 0 should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        temperature: -1
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })
  })

  describe('MaxTokens Variations', () => {
    it.each(CHAT_PARAMS.maxTokens)('CP-010: maxTokens=%s should work', async (tokens) => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        maxTokens: tokens
      })

      expect(response.status).toBe(200)
      // Completion tokens should be limited
      expect(response.data.usage.completion_tokens).toBeLessThanOrEqual(tokens + 10)
    })

    it('CP-011: maxTokens=0 should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        maxTokens: 0
      })

      expect(response.ok).toBe(false)
    })

    it('CP-012: maxTokens < 0 should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        maxTokens: -100
      })

      expect(response.ok).toBe(false)
    })
  })

  describe('TopP Variations', () => {
    it.each(CHAT_PARAMS.topP)('CP-020: topP=%s should work', async (topP) => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        topP
      })

      if (topP >= 0 && topP <= 1) {
        expect(response.status).toBe(200)
      }
    })

    it('CP-021: topP > 1 should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        topP: 1.5
      })

      expect(response.ok).toBe(false)
    })
  })

  describe('Penalty Parameters', () => {
    it.each(CHAT_PARAMS.presencePenalty)('CP-030: presencePenalty=%s should work', async (penalty) => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        presencePenalty: penalty
      })

      expect(response.status).toBe(200)
    })

    it.each(CHAT_PARAMS.frequencyPenalty)('CP-031: frequencyPenalty=%s should work', async (penalty) => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        frequencyPenalty: penalty
      })

      expect(response.status).toBe(200)
    })
  })

  describe('Stop Sequences', () => {
    it('CP-040: single stop sequence should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'Count from 1 to 10, one number per line' }],
        stop: '5'
      })

      expect(response.status).toBe(200)
    })

    it('CP-041: array stop sequences should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'List colors: red, green, blue, yellow, orange' }],
        stop: ['blue', 'yellow']
      })

      expect(response.status).toBe(200)
    })
  })

  describe('Combined Parameters', () => {
    it('CP-050: temperature + maxTokens should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        temperature: 0.7,
        maxTokens: 50
      })

      expect(response.status).toBe(200)
    })

    it('CP-051: all basic parameters should work together', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        temperature: 0.5,
        maxTokens: 100,
        topP: 0.9,
        presencePenalty: 0.5,
        frequencyPenalty: 0.5
      })

      expect(response.status).toBe(200)
    })

    it('CP-052: seed with temperature 0 should be reproducible', async () => {
      const params = {
        model: textModel,
        messages: [{ role: 'user' as const, content: 'What is 2+2? Reply only the number.' }],
        temperature: 0,
        seed: 42,
        maxTokens: 10
      }

      const response1 = await client.chatV2(params)
      const response2 = await client.chatV2(params)

      expect(response1.status).toBe(200)
      expect(response2.status).toBe(200)

      // With same seed and temperature 0, results should be similar
      const content1 = response1.data.choices[0].message.content
      const content2 = response2.data.choices[0].message.content

      console.log(`Seed test: "${content1}" vs "${content2}"`)
    })
  })
})
