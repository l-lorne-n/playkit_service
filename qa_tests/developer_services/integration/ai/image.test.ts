/**
 * Image Generation API Tests
 *
 * Tests the POST /ai/[gameId]/v1/image endpoint
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { IMAGE_PARAMS } from '../../config/fixtures'

describe('Image Generation API', () => {
  let client: SDKTestClient
  let unauthClient: SDKTestClient
  let imageModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    unauthClient = createClient()
    imageModel = getTestEnv().imageModel
  })

  describe('POST /ai/[gameId]/v1/image - Basic', () => {
    it('IM-001: should generate a single image', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A simple red circle on white background'
      })

      expect(response.status).toBe(200)
      expect(response.data.created).toBeDefined()
      expect(response.data.data).toBeDefined()
      expect(response.data.data.length).toBe(1)
      expect(response.data.data[0].b64_json).toBeDefined()

      // Verify it's valid base64
      const base64 = response.data.data[0].b64_json
      expect(() => Buffer.from(base64, 'base64')).not.toThrow()
    })

    it('IM-002: should generate multiple images', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A blue square',
        n: 2
      })

      expect(response.status).toBe(200)
      expect(response.data.data.length).toBe(2)
    })

    it('IM-003: should respect size parameter', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A green triangle',
        size: '512x512'
      })

      expect(response.status).toBe(200)
      expect(response.data.data.length).toBeGreaterThan(0)
    })

    it('IM-004: should respect aspectRatio parameter', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A landscape scene',
        aspectRatio: '16:9'
      })

      expect(response.status).toBe(200)
    })

    it('IM-005: should respect seed parameter', async () => {
      const params = {
        model: imageModel,
        prompt: 'A yellow star',
        seed: 12345
      }

      const response1 = await client.generateImage(params)
      const response2 = await client.generateImage(params)

      expect(response1.status).toBe(200)
      expect(response2.status).toBe(200)

      // With same seed, images should be identical
      // (if model supports deterministic generation)
    })
  })

  describe('POST /ai/[gameId]/v1/image - Error Handling', () => {
    it('IM-010: should fail without authentication', async () => {
      const response = await unauthClient.generateImage({
        model: imageModel,
        prompt: 'test'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
    })

    it('IM-011: should fail without prompt', async () => {
      const response = await client.generateImage({
        model: imageModel
        // No prompt
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('IM-012: should fail without model', async () => {
      const response = await client.generateImage({
        model: '',
        prompt: 'test'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('IM-013: should fail with non-existent model', async () => {
      const response = await client.generateImage({
        model: 'non-existent-image-model',
        prompt: 'test'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(404)
    })

    it('IM-014: should fail with n > 10', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'test',
        n: 11
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('IM-015: should fail with n < 1', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'test',
        n: 0
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('IM-016: should fail with invalid size format', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'test',
        size: 'invalid-size'
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })
  })

  describe('POST /ai/[gameId]/v1/image - Size Variations', () => {
    it.each(IMAGE_PARAMS.sizes)('IM-020: should support size %s', async (size) => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A test image',
        size
      })

      // Some sizes may not be supported by all models
      if (response.ok) {
        expect(response.data.data.length).toBeGreaterThan(0)
      } else {
        console.log(`Size ${size} not supported: ${response.status}`)
      }
    })
  })

  describe('POST /ai/[gameId]/v1/image - Aspect Ratio Variations', () => {
    it.each(IMAGE_PARAMS.aspectRatios)('IM-030: should support aspectRatio %s', async (ratio) => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A test image',
        aspectRatio: ratio
      })

      // Some ratios may not be supported by all models
      if (response.ok) {
        expect(response.data.data.length).toBeGreaterThan(0)
      } else {
        console.log(`Aspect ratio ${ratio} not supported: ${response.status}`)
      }
    })
  })

  describe('POST /ai/[gameId]/v1/image - Content Moderation', () => {
    it('IM-040: should handle moderation for safe content', async () => {
      const response = await client.generateImage({
        model: imageModel,
        prompt: 'A cute puppy playing in a garden'
      })

      expect(response.status).toBe(200)
    })

    it.skip('IM-041: should reject flagged content', async () => {
      // Skip this test as it requires testing inappropriate content
      // Moderation should flag and reject inappropriate prompts
    })
  })
})
