/**
 * Chat v2 API Tests
 *
 * Tests the POST /ai/[gameId]/v2/chat endpoint
 * Enhanced features: structured output, tool calling, thinking
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { VALID_MESSAGES, TEST_SCHEMAS, TEST_TOOLS } from '../../config/fixtures'

describe('Chat v2 API', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  describe('POST /ai/[gameId]/v2/chat - Basic', () => {
    it('C2-001: should complete chat successfully', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple
      })

      expect(response.status).toBe(200)
      expect(response.data.choices).toBeDefined()
      expect(response.data.choices[0].message.content).toBeDefined()
    })

    it('C2-002: should be backwards compatible with v1 parameters', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.withSystem,
        temperature: 0.5,
        maxTokens: 100
      })

      expect(response.status).toBe(200)
    })
  })

  describe('POST /ai/[gameId]/v2/chat - Structured Output', () => {
    it('C2-010: should return structured object output', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a person with name "John Doe" and age 30' }
        ],
        schema: TEST_SCHEMAS.simple,
        output: 'object'
      })

      expect(response.status).toBe(200)

      // Parse the response content as JSON
      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(parsed.name).toBeDefined()
      expect(typeof parsed.name).toBe('string')
      expect(parsed.age).toBeDefined()
      expect(typeof parsed.age).toBe('number')
    })

    it('C2-011: should return structured array output', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate 3 shopping items with quantities' }
        ],
        schema: TEST_SCHEMAS.arrayItem,
        output: 'array'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(Array.isArray(parsed)).toBe(true)
      if (parsed.length > 0) {
        expect(parsed[0].item).toBeDefined()
        expect(parsed[0].quantity).toBeDefined()
      }
    })

    it('C2-012: should return enum output', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Pick a color for the sky' }
        ],
        output: 'enum',
        enum: TEST_SCHEMAS.enumValues as unknown as string[]
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      expect(TEST_SCHEMAS.enumValues).toContain(content)
    })

    it('C2-013: should handle nested schema', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a user John Smith with scores 85, 90, 95' }
        ],
        schema: TEST_SCHEMAS.nested,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const content = response.data.choices[0].message.content
      const parsed = JSON.parse(content)

      expect(parsed.user).toBeDefined()
      expect(parsed.user.firstName).toBeDefined()
      expect(parsed.user.lastName).toBeDefined()
      expect(Array.isArray(parsed.scores)).toBe(true)
    })

    it('C2-014: should fail with invalid schema', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        schema: { invalid: 'not a valid schema' },
        output: 'object'
      })

      // May succeed or fail depending on validation
      // Document the behavior
      console.log(`Invalid schema response: ${response.status}`)
    })

    it('C2-015: should fail with enum output but no enum values', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        output: 'enum'
        // Missing enum array
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })
  })

  describe('POST /ai/[gameId]/v2/chat - Tool Calling', () => {
    it('C2-020: should call a single tool', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather in Tokyo?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeDefined()
      expect(message.tool_calls!.length).toBeGreaterThan(0)

      const toolCall = message.tool_calls![0]
      expect(toolCall.function.name).toBe('getWeather')

      // Verify arguments are valid JSON
      const args = JSON.parse(toolCall.function.arguments)
      expect(args.city).toBeDefined()
    })

    it('C2-021: should call from multiple tools', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Calculate the sum of 1, 2, 3, 4, 5' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeDefined()

      // Should choose calculateSum
      const toolCall = message.tool_calls![0]
      expect(toolCall.function.name).toBe('calculateSum')
    })

    it('C2-022: should respect tool_choice=auto', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Hello, how are you?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'auto'
      })

      expect(response.status).toBe(200)
      // Model may or may not call tool with auto
    })

    it('C2-023: should respect tool_choice=none', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather in Tokyo?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'none'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      // Should not call any tools
      expect(message.tool_calls).toBeUndefined()
    })

    it('C2-024: should call specific tool when specified', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Help me with something' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum],
        tool_choice: { type: 'function', function: { name: 'calculateSum' } }
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeDefined()
      expect(message.tool_calls![0].function.name).toBe('calculateSum')
    })

    it('C2-025: should fail with tools and schema together', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        tools: [TEST_TOOLS.getWeather],
        schema: TEST_SCHEMAS.simple,
        output: 'object'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })
  })

  describe('POST /ai/[gameId]/v2/chat - Thinking', () => {
    it.skip('C2-030: should enable thinking mode', async () => {
      // Thinking mode requires specific model support
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is 15 * 17?' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 2048
        }
      })

      expect(response.status).toBe(200)
    })

    it.skip('C2-031: should respect thinking budget', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Solve this step by step: What is the square root of 144?' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 5000
        }
      })

      expect(response.status).toBe(200)
    })
  })

  describe('POST /ai/[gameId]/v2/chat - Combined Features', () => {
    it('C2-040: should work with temperature and structured output', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Generate a random person' }
        ],
        temperature: 1.0,
        schema: TEST_SCHEMAS.simple,
        output: 'object'
      })

      expect(response.status).toBe(200)

      const parsed = JSON.parse(response.data.choices[0].message.content)
      expect(parsed.name).toBeDefined()
      expect(parsed.age).toBeDefined()
    })

    it('C2-041: should work with maxTokens and tool calling', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather?' }
        ],
        maxTokens: 500,
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)
    })
  })
})
