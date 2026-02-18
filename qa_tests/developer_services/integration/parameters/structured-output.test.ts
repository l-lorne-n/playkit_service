/**
 * Structured Output Tests
 *
 * Comprehensive tests for JSON schema-based structured outputs
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { TEST_SCHEMAS } from '../../config/fixtures'

describe('Structured Output', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  describe('Object Output', () => {
    it('SO-001: simple object schema', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a person named Alice who is 25 years old' }
        ],
        schema: TEST_SCHEMAS.simple,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(typeof parsed.name).toBe('string')
      expect(typeof parsed.age).toBe('number')
    })

    it('SO-002: nested object schema', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Create a user Bob Johnson with test scores 90, 85, 95' }
        ],
        schema: TEST_SCHEMAS.nested,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(parsed.user).toBeDefined()
      expect(typeof parsed.user.firstName).toBe('string')
      expect(typeof parsed.user.lastName).toBe('string')
      expect(Array.isArray(parsed.scores)).toBe(true)
      parsed.scores.forEach((score: unknown) => {
        expect(typeof score).toBe('number')
      })
    })

    it('SO-003: object with optional fields', async () => {
      const optionalSchema = {
        type: 'object' as const,
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          priority: { type: 'number' }
        },
        required: ['title']
      }

      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Create a task with title "Buy groceries"' }
        ],
        schema: optionalSchema,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(parsed.title).toBeDefined()
    })

    it('SO-004: object with schema name and description', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a person' }
        ],
        schema: TEST_SCHEMAS.simple,
        output: 'object',
        schemaName: 'Person',
        schemaDescription: 'A person with name and age'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(parsed.name).toBeDefined()
      expect(parsed.age).toBeDefined()
    })
  })

  describe('Array Output', () => {
    it('SO-010: array of objects', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate 3 shopping list items' }
        ],
        schema: TEST_SCHEMAS.arrayItem,
        output: 'array'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(Array.isArray(parsed)).toBe(true)
      expect(parsed.length).toBeGreaterThan(0)

      parsed.forEach((item: { item: unknown; quantity: unknown }) => {
        expect(typeof item.item).toBe('string')
        expect(typeof item.quantity).toBe('number')
      })
    })

    it('SO-011: array of simple types', async () => {
      const numberArraySchema = {
        type: 'number' as const
      }

      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate 5 random numbers between 1 and 100' }
        ],
        schema: numberArraySchema,
        output: 'array'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(Array.isArray(parsed)).toBe(true)

      parsed.forEach((num: unknown) => {
        expect(typeof num).toBe('number')
      })
    })
  })

  describe('Enum Output', () => {
    it('SO-020: basic enum selection', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What color is the sky on a clear day?' }
        ],
        output: 'enum',
        enum: ['red', 'green', 'blue', 'yellow']
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      expect(['red', 'green', 'blue', 'yellow']).toContain(content)
    })

    it('SO-021: enum with many options', async () => {
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What day comes after Wednesday?' }
        ],
        output: 'enum',
        enum: days
      })

      expect(response.status).toBe(200)
      expect(days).toContain(response.data.choices[0].message.content)
    })

    it('SO-022: enum without enum array should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'Pick something' }],
        output: 'enum'
        // Missing enum array
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })
  })

  describe('No-Schema Output', () => {
    it('SO-030: no-schema returns valid JSON', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Return any valid JSON object' }
        ],
        output: 'no-schema'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      expect(() => JSON.parse(content)).not.toThrow()
    })
  })

  describe('Complex Schemas', () => {
    it('SO-040: deeply nested schema', async () => {
      const deepSchema = {
        type: 'object' as const,
        properties: {
          company: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              departments: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    headCount: { type: 'number' }
                  }
                }
              }
            }
          }
        }
      }

      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Create a company called TechCorp with 2 departments' }
        ],
        schema: deepSchema,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(parsed.company).toBeDefined()
      expect(parsed.company.name).toBeDefined()
    })

    it('SO-041: schema with multiple types', async () => {
      const multiTypeSchema = {
        type: 'object' as const,
        properties: {
          stringField: { type: 'string' },
          numberField: { type: 'number' },
          booleanField: { type: 'boolean' },
          arrayField: { type: 'array', items: { type: 'string' } }
        },
        required: ['stringField', 'numberField', 'booleanField', 'arrayField']
      }

      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a test object with all field types' }
        ],
        schema: multiTypeSchema,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(typeof parsed.stringField).toBe('string')
      expect(typeof parsed.numberField).toBe('number')
      expect(typeof parsed.booleanField).toBe('boolean')
      expect(Array.isArray(parsed.arrayField)).toBe(true)
    })
  })

  describe('Error Cases', () => {
    it('SO-050: invalid output type should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'test' }],
        output: 'invalid' as 'object'
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })

    it('SO-051: malformed schema should handle gracefully', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'test' }],
        schema: { notAValidSchema: true },
        output: 'object'
      })

      // May succeed with best effort or fail with validation error
      console.log(`Malformed schema result: ${response.status}`)
    })
  })
})
