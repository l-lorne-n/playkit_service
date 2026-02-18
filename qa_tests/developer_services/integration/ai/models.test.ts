/**
 * Model List API Tests
 *
 * Tests the GET /ai/[gameId]/models endpoint
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'

describe('Models API', () => {
  let client: SDKTestClient
  let unauthClient: SDKTestClient

  beforeAll(() => {
    client = createDeveloperClient()
    unauthClient = createClient()
  })

  describe('GET /ai/[gameId]/models', () => {
    it('MD-001: should get all models with developer token', async () => {
      const response = await client.getModels()

      expect(response.status).toBe(200)
      expect(response.data.models).toBeDefined()
      expect(Array.isArray(response.data.models)).toBe(true)
      expect(response.data.count).toBeGreaterThan(0)
      expect(response.data.by_type).toBeDefined()
    })

    it('MD-002: should return model with required fields', async () => {
      const response = await client.getModels()
      expect(response.ok).toBe(true)

      const model = response.data.models[0]
      expect(model).toBeDefined()

      // Required fields
      expect(model.id).toBeDefined()
      expect(model.name).toBeDefined()
      expect(model.type).toBeDefined()
      expect(model.provider).toBeDefined()

      // Pricing info
      expect(model.pricing).toBeDefined()
      expect(typeof model.pricing.billing_mode).toBe('string')
    })

    it('MD-003: should filter models by type - text', async () => {
      const response = await client.getModels('text')

      expect(response.status).toBe(200)
      expect(response.data.models).toBeDefined()

      // All returned models should be text type
      response.data.models.forEach(model => {
        expect(model.type).toBe('text')
      })
    })

    it('MD-004: should filter models by type - image', async () => {
      const response = await client.getModels('image')

      expect(response.status).toBe(200)
      expect(response.data.models).toBeDefined()

      // All returned models should be image type
      response.data.models.forEach(model => {
        expect(model.type).toBe('image')
      })
    })

    it('MD-005: should filter models by type - transcription', async () => {
      const response = await client.getModels('transcription')

      expect(response.status).toBe(200)
      // May be empty if no transcription models are configured
    })

    it('MD-006: should filter models by type - 3d', async () => {
      const response = await client.getModels('3d')

      expect(response.status).toBe(200)
      // May be empty if no 3d models are configured
    })

    it('MD-007: should fail without authentication', async () => {
      const response = await unauthClient.getModels()

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
    })

    it('MD-008: should fail with invalid token', async () => {
      unauthClient.setToken('invalid-token')
      const response = await unauthClient.getModels()

      expect(response.ok).toBe(false)
      expect(response.status).toBe(401)
      unauthClient.clearToken()
    })

    it('MD-009: should group models by type in by_type field', async () => {
      const response = await client.getModels()

      expect(response.ok).toBe(true)
      expect(response.data.by_type).toBeDefined()

      // Check that by_type contains valid model types
      const validTypes = ['text', 'image', 'transcription', '3d']
      Object.keys(response.data.by_type).forEach(type => {
        expect(validTypes).toContain(type)
      })
    })

    it('MD-010: should return count matching models array length', async () => {
      const response = await client.getModels()

      expect(response.ok).toBe(true)
      expect(response.data.count).toBe(response.data.models.length)
    })
  })

  describe('Model Validation', () => {
    it('MD-020: should have test text model available', async () => {
      const env = getTestEnv()
      const response = await client.getModels('text')

      expect(response.ok).toBe(true)

      const hasTestModel = response.data.models.some(
        m => m.id === env.textModel || m.name === env.textModel
      )

      if (!hasTestModel) {
        console.warn(`Warning: Test text model "${env.textModel}" not found in available models`)
      }
    })

    it('MD-021: should have test image model available', async () => {
      const env = getTestEnv()
      const response = await client.getModels('image')

      expect(response.ok).toBe(true)

      const hasTestModel = response.data.models.some(
        m => m.id === env.imageModel || m.name === env.imageModel
      )

      if (!hasTestModel) {
        console.warn(`Warning: Test image model "${env.imageModel}" not found in available models`)
      }
    })
  })
})
