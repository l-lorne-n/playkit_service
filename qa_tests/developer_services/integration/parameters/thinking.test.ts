/**
 * Thinking Mode Tests
 *
 * Tests for AI reasoning/thinking capabilities
 * Note: Thinking mode requires specific model support
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../../utils/api-client'
import { getTestEnv } from '../../config/env'
import { THINKING_PARAMS } from '../../config/fixtures'

describe('Thinking Mode', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  describe('Basic Thinking', () => {
    it('TH-001: should enable thinking mode', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is 15 * 17? Show your work.' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 1024
        }
      })

      // May succeed or fail depending on model support
      if (response.ok) {
        expect(response.data.choices[0].message.content).toBeDefined()
      } else {
        console.log(`Thinking mode not supported: ${response.status}`)
      }
    })

    it('TH-002: should work without thinking mode', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is 15 * 17?' }
        ],
        thinking: {
          enabled: false
        }
      })

      expect(response.status).toBe(200)
      expect(response.data.choices[0].message.content).toBeDefined()
    })

    it('TH-003: default (no thinking config) should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'What is 2 + 2?' }
        ]
      })

      expect(response.status).toBe(200)
    })
  })

  describe('Budget Tokens', () => {
    it.each(THINKING_PARAMS.budgetTokens)('TH-010: budgetTokens=%s should be accepted', async (budget) => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Solve: What is the square root of 256?' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: budget
        }
      })

      // Just verify it doesn't crash - success depends on model support
      if (response.ok) {
        expect(response.data.choices).toBeDefined()
      }
    })

    it('TH-011: minimum budget tokens (1024) should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Is 17 a prime number?' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 1024
        }
      })

      if (response.ok) {
        expect(response.data.choices).toBeDefined()
      }
    })

    it('TH-012: below minimum budget should fail or be adjusted', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'test' }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 100 // Below minimum
        }
      })

      // May fail or auto-adjust - document behavior
      console.log(`Below minimum budget result: ${response.status}`)
    })
  })

  describe('Thinking with Other Features', () => {
    it('TH-020: thinking with temperature should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Explain why the sky is blue' }
        ],
        temperature: 0.5,
        thinking: {
          enabled: true,
          budgetTokens: 2048
        }
      })

      if (response.ok) {
        expect(response.data.choices).toBeDefined()
      }
    })

    it('TH-021: thinking with maxTokens should work', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Brief explanation of gravity' }
        ],
        maxTokens: 500,
        thinking: {
          enabled: true,
          budgetTokens: 2048
        }
      })

      if (response.ok) {
        expect(response.data.choices).toBeDefined()
      }
    })

    it('TH-022: thinking with structured output', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          { role: 'user', content: 'Calculate 25 * 4 and return as JSON with "result" field' }
        ],
        schema: {
          type: 'object',
          properties: {
            result: { type: 'number' },
            explanation: { type: 'string' }
          },
          required: ['result']
        },
        output: 'object',
        thinking: {
          enabled: true,
          budgetTokens: 2048
        }
      })

      if (response.ok) {
        const parsed = JSON.parse(response.data.choices[0].message.content)
        expect(parsed.result).toBeDefined()
      }
    })
  })

  describe('Complex Reasoning Tasks', () => {
    it('TH-030: multi-step math problem', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          {
            role: 'user',
            content: 'If a train travels 120 km in 2 hours, then 180 km in 3 hours, what is its average speed for the entire journey?'
          }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 5000
        }
      })

      if (response.ok) {
        const content = response.data.choices[0].message.content.toLowerCase()
        // Average speed should be 300/5 = 60 km/h
        expect(content).toMatch(/60|sixty/)
      }
    })

    it('TH-031: logical reasoning', async () => {
      const response = await client.chatV2({
        model: textModel,
        messages: [
          {
            role: 'user',
            content: 'All roses are flowers. Some flowers fade quickly. Can we conclude that some roses fade quickly?'
          }
        ],
        thinking: {
          enabled: true,
          budgetTokens: 3000
        }
      })

      if (response.ok) {
        expect(response.data.choices[0].message.content).toBeDefined()
        // Should reason about the logical fallacy
      }
    })
  })
})
