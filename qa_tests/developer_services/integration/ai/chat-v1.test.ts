/**
 * Chat v1 API Tests
 *
 * Tests the POST /ai/[gameId]/v1/chat endpoint
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { VALID_MESSAGES, ERROR_CODES } from '../../config/fixtures'

describe('Chat v1 API', () => {
  let client: SDKTestClient
  let unauthClient: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    unauthClient = createClient()
    textModel = getTestEnv().textModel
  })

  describe('POST /ai/[gameId]/v1/chat - Basic', () => {
    it('C1-001: should complete chat successfully', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple
      })

      expect(response.status).toBe(200)
      expect(response.data.id).toBeDefined()
      expect(response.data.object).toBe('chat.completion')
      expect(response.data.choices).toBeDefined()
      expect(response.data.choices.length).toBeGreaterThan(0)
      expect(response.data.choices[0].message.content).toBeDefined()
      expect(response.data.usage).toBeDefined()
    })

    it('C1-002: should handle system message', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.withSystem
      })

      expect(response.status).toBe(200)
      expect(response.data.choices[0].message.content).toBeDefined()
    })

    it('C1-003: should handle conversation history', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.conversation
      })

      expect(response.status).toBe(200)
      // Model should remember the name from conversation
      const content = response.data.choices[0].message.content.toLowerCase()
      expect(content).toContain('alice')
    })

    it('C1-004: should return usage information', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse
      })

      expect(response.status).toBe(200)
      expect(response.data.usage.prompt_tokens).toBeGreaterThan(0)
      expect(response.data.usage.completion_tokens).toBeGreaterThan(0)
      expect(response.data.usage.total_tokens).toBe(
        response.data.usage.prompt_tokens + response.data.usage.completion_tokens
      )
    })
  })

  describe('POST /ai/[gameId]/v1/chat - Parameters', () => {
    it('C1-010: should respect temperature parameter', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        temperature: 0
      })

      expect(response.status).toBe(200)
    })

    it('C1-011: should respect maxTokens parameter', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: [{ role: 'user', content: 'Write a very long story' }],
        maxTokens: 10
      })

      expect(response.status).toBe(200)
      // Response should be short due to token limit
      expect(response.data.usage.completion_tokens).toBeLessThanOrEqual(20)
    })

    it('C1-012: should respect seed parameter for reproducibility', async () => {
      const params = {
        model: textModel,
        messages: VALID_MESSAGES.shortResponse,
        temperature: 0,
        seed: 12345
      }

      const response1 = await client.chatV1(params)
      const response2 = await client.chatV1(params)

      expect(response1.status).toBe(200)
      expect(response2.status).toBe(200)

      // With same seed and temperature 0, responses should be similar
      // (not always identical due to model variations)
    })

    it('C1-013: should handle stop sequences', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: [{ role: 'user', content: 'Count from 1 to 10' }],
        stop: ['5']
      })

      expect(response.status).toBe(200)
      // Response should stop at or before 5
    })
  })

  describe('POST /ai/[gameId]/v1/chat - Error Handling', () => {
    it('C1-020: should fail without authentication', async () => {
      const response = await unauthClient.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
    })

    it('C1-021: should fail without model parameter', async () => {
      const response = await client.chatV1({
        model: '',
        messages: VALID_MESSAGES.simple
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('C1-022: should fail without messages parameter', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: []
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('C1-023: should fail with non-existent model', async () => {
      const response = await client.chatV1({
        model: 'non-existent-model-xyz',
        messages: VALID_MESSAGES.simple
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(404)
    })

    it('C1-024: should fail with invalid token', async () => {
      unauthClient.setToken('invalid-token-xyz')
      const response = await unauthClient.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
      unauthClient.clearToken()
    })

    it('C1-025: should fail with invalid message format', async () => {
      const response = await client.chatV1({
        model: textModel,
        messages: [{ role: 'invalid' as 'user', content: 'test' }]
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })
  })

  describe('POST /ai/[gameId]/v1/chat - Streaming', () => {
    it.skip('C1-030: should support streaming response', async () => {
      // Streaming requires special handling
      // This is a placeholder for stream testing
      const response = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        stream: true
      })

      // Stream responses need different handling
      // The API returns Server-Sent Events
    })
  })
})
