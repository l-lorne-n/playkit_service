/**
 * Tool Calling Tests
 *
 * Comprehensive tests for function calling / tool use
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { TEST_TOOLS } from '../../config/fixtures'

describe('Tool Calling', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  describe('Single Tool', () => {
    it('TC-001: should call single tool when required', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather in New York?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeDefined()
      expect(message.tool_calls!.length).toBe(1)

      const toolCall = message.tool_calls![0]
      expect(toolCall.type).toBe('function')
      expect(toolCall.function.name).toBe('getWeather')
      expect(toolCall.id).toBeDefined()

      // Parse and validate arguments
      const args = JSON.parse(toolCall.function.arguments)
      expect(args.city).toBeDefined()
      expect(args.city.toLowerCase()).toContain('new york')
    })

    it('TC-002: tool call arguments should be valid JSON', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather in Tokyo in celsius?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]
      expect(() => JSON.parse(toolCall.function.arguments)).not.toThrow()

      const args = JSON.parse(toolCall.function.arguments)
      expect(args.city).toBeDefined()
    })
  })

  describe('Multiple Tools', () => {
    it('TC-010: should choose correct tool from multiple options', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Add up these numbers: 1, 2, 3, 4, 5' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]
      expect(toolCall.function.name).toBe('calculateSum')

      const args = JSON.parse(toolCall.function.arguments)
      expect(Array.isArray(args.numbers)).toBe(true)
    })

    it('TC-011: should call weather tool for weather query', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Is it raining in London?' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum, TEST_TOOLS.searchDatabase],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]
      expect(toolCall.function.name).toBe('getWeather')
    })

    it('TC-012: should handle all three tools available', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Search the database for users named John' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum, TEST_TOOLS.searchDatabase],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]
      expect(toolCall.function.name).toBe('searchDatabase')

      const args = JSON.parse(toolCall.function.arguments)
      expect(args.query).toBeDefined()
    })
  })

  describe('Tool Choice Options', () => {
    it('TC-020: tool_choice=auto may not call tools', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Hello, how are you today?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'auto'
      })

      expect(response.status).toBe(200)
      // Model decides whether to call tool - just verify response
    })

    it('TC-021: tool_choice=none should not call tools', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is the weather in Paris?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'none'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeUndefined()
      expect(message.content).toBeDefined()
    })

    it('TC-022: tool_choice=required must call a tool', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Just say hello' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const message = response.data.choices[0].message
      expect(message.tool_calls).toBeDefined()
      expect(message.tool_calls!.length).toBeGreaterThan(0)
    })

    it('TC-023: specific function choice should force that function', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'I need help' }
        ],
        tools: [TEST_TOOLS.getWeather, TEST_TOOLS.calculateSum],
        tool_choice: {
          type: 'function',
          function: { name: 'calculateSum' }
        }
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]
      expect(toolCall.function.name).toBe('calculateSum')
    })
  })

  describe('Tool Calling with Parameters', () => {
    it('TC-030: should work with temperature', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Calculate 10 + 20' }
        ],
        tools: [TEST_TOOLS.calculateSum],
        tool_choice: 'required',
        temperature: 0
      })

      expect(response.status).toBe(200)
      expect(response.data.choices[0].message.tool_calls).toBeDefined()
    })

    it('TC-031: should work with maxTokens', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Weather in Berlin?' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required',
        maxTokens: 500
      })

      expect(response.status).toBe(200)
    })
  })

  describe('Error Cases', () => {
    it('TC-040: tools with schema should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'test' }],
        tools: [TEST_TOOLS.getWeather],
        schema: { type: 'object', properties: { name: { type: 'string' } } },
        output: 'object'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('TC-041: invalid tool format should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'test' }],
        tools: [{ invalid: 'tool' }] as unknown as typeof TEST_TOOLS.getWeather[],
        tool_choice: 'required'
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })

    it('TC-042: specific function that does not exist should fail', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'test' }],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: {
          type: 'function',
          function: { name: 'nonExistentFunction' }
        }
      })

      expect(response.ok).toBe(false)
      expect([400, 422]).toContain(response.status)
    })
  })

  describe('Tool Response Format', () => {
    it('TC-050: tool call should have required fields', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Weather check for Seattle' }
        ],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })

      expect(response.status).toBe(200)

      const toolCall = response.data.choices[0].message.tool_calls![0]

      // Required fields
      expect(toolCall.id).toBeDefined()
      expect(typeof toolCall.id).toBe('string')
      expect(toolCall.type).toBe('function')
      expect(toolCall.function).toBeDefined()
      expect(toolCall.function.name).toBeDefined()
      expect(toolCall.function.arguments).toBeDefined()
    })
  })
})
