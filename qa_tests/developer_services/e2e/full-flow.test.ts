/**
 * End-to-End Full Flow Tests
 *
 * Tests the complete SDK workflow:
 * 1. Device Authentication → Get Token
 * 2. Get Available Models
 * 3. AI Inference (Chat, Image, etc.)
 * 4. Token Refresh
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, createDeveloperClient, SDKTestClient } from '../utils/api-client'
import { generatePKCE } from '../utils/pkce'
import { poll, wait } from '../utils/wait'
import { getTestEnv } from '../config/env'
import { VALID_MESSAGES, TEST_SCHEMAS, TEST_TOOLS } from '../config/fixtures'

describe('E2E: Complete SDK Flow', () => {
  let client: SDKTestClient
  let textModel: string
  let imageModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    const env = getTestEnv()
    textModel = env.textModel
    imageModel = env.imageModel
  })

  describe('Flow 1: Developer Token Flow', () => {
    it('E2E-001: complete flow with developer token', async () => {
      // Step 1: Get available models
      console.log('Step 1: Getting available models...')
      const modelsResponse = await client.getModels()
      expect(modelsResponse.status).toBe(200)
      expect(modelsResponse.data.models.length).toBeGreaterThan(0)
      console.log(`Found ${modelsResponse.data.count} models`)

      // Step 2: Basic chat
      console.log('Step 2: Basic chat completion...')
      const chatResponse = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse
      })
      expect(chatResponse.status).toBe(200)
      expect(chatResponse.data.choices[0].message.content).toBeDefined()
      console.log(`Chat response: "${chatResponse.data.choices[0].message.content}"`)

      // Step 3: Chat with parameters
      console.log('Step 3: Chat with parameters...')
      const paramChatResponse = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'Reply OK if you understand' }],
        temperature: 0.5,
        maxTokens: 50
      })
      expect(paramChatResponse.status).toBe(200)
      console.log('Parameterized chat completed')

      // Step 4: Structured output
      console.log('Step 4: Structured output...')
      const structuredResponse = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'Generate a test person' }],
        schema: TEST_SCHEMAS.simple,
        output: 'object'
      })
      expect(structuredResponse.status).toBe(200)
      const parsed = JSON.parse(structuredResponse.data.choices[0].message.content)
      expect(parsed.name).toBeDefined()
      console.log(`Generated person: ${JSON.stringify(parsed)}`)

      // Step 5: Tool calling
      console.log('Step 5: Tool calling...')
      const toolResponse = await client.chatV2({
        model: textModel,
        messages: [{ role: 'user', content: 'What is the weather in Tokyo?' }],
        tools: [TEST_TOOLS.getWeather],
        tool_choice: 'required'
      })
      expect(toolResponse.status).toBe(200)
      expect(toolResponse.data.choices[0].message.tool_calls).toBeDefined()
      console.log('Tool calling completed')

      console.log('✓ All steps completed successfully!')
    })
  })

  describe('Flow 2: Image Generation Flow', () => {
    it('E2E-010: generate and validate image', async () => {
      // Step 1: Get image models
      console.log('Step 1: Getting image models...')
      const modelsResponse = await client.getModels('image')
      expect(modelsResponse.status).toBe(200)
      console.log(`Found ${modelsResponse.data.count} image models`)

      // Step 2: Generate image
      console.log('Step 2: Generating image...')
      const imageResponse = await client.generateImage({
        model: imageModel,
        prompt: 'A simple red circle on white background',
        n: 1
      })

      expect(imageResponse.status).toBe(200)
      expect(imageResponse.data.data.length).toBe(1)

      // Step 3: Validate image data
      const imageData = imageResponse.data.data[0].b64_json
      expect(imageData).toBeDefined()
      expect(imageData.length).toBeGreaterThan(100)

      // Verify it's valid base64
      const decoded = Buffer.from(imageData, 'base64')
      expect(decoded.length).toBeGreaterThan(0)
      console.log(`Generated image: ${decoded.length} bytes`)

      console.log('✓ Image generation flow completed!')
    })
  })

  describe('Flow 3: Multi-turn Conversation', () => {
    it('E2E-020: multi-turn conversation with context', async () => {
      const messages: Array<{ role: 'user' | 'assistant'; content: string }> = []

      // Turn 1
      console.log('Turn 1: Introducing name...')
      messages.push({ role: 'user', content: 'My name is TestUser123' })

      const response1 = await client.chatV1({
        model: textModel,
        messages
      })
      expect(response1.status).toBe(200)
      messages.push({
        role: 'assistant',
        content: response1.data.choices[0].message.content
      })

      // Turn 2
      console.log('Turn 2: Asking for name...')
      messages.push({ role: 'user', content: 'What is my name?' })

      const response2 = await client.chatV1({
        model: textModel,
        messages
      })
      expect(response2.status).toBe(200)

      // Verify context is maintained
      const answer = response2.data.choices[0].message.content.toLowerCase()
      expect(answer).toContain('testuser123')
      console.log(`Context maintained: "${response2.data.choices[0].message.content}"`)

      console.log('✓ Multi-turn conversation completed!')
    })
  })

  describe('Flow 4: Error Recovery', () => {
    it('E2E-030: handle and recover from errors', async () => {
      // Step 1: Try invalid model (should fail)
      console.log('Step 1: Testing error handling with invalid model...')
      const invalidResponse = await client.chatV1({
        model: 'non-existent-model-xyz',
        messages: VALID_MESSAGES.simple
      })
      expect(invalidResponse.ok).toBe(false)
      expect(invalidResponse.status).toBe(404)
      console.log('Error handled correctly')

      // Step 2: Recover with valid model
      console.log('Step 2: Recovering with valid model...')
      const validResponse = await client.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.simple
      })
      expect(validResponse.status).toBe(200)
      console.log('Recovery successful')

      // Step 3: Test parameter error
      console.log('Step 3: Testing parameter validation...')
      const paramErrorResponse = await client.chatV2({
        model: textModel,
        messages: VALID_MESSAGES.simple,
        output: 'enum'
        // Missing enum array - should fail
      })
      expect(paramErrorResponse.ok).toBe(false)
      console.log('Parameter validation working')

      // Step 4: Continue normal operation
      console.log('Step 4: Continuing normal operation...')
      const normalResponse = await client.chatV1({
        model: textModel,
        messages: [{ role: 'user', content: 'Say OK' }]
      })
      expect(normalResponse.status).toBe(200)
      console.log('Normal operation resumed')

      console.log('✓ Error recovery flow completed!')
    })
  })

  describe('Flow 5: Device Auth Flow (Manual)', () => {
    it.skip('E2E-100: complete device auth flow', async () => {
      const env = getTestEnv()
      if (env.skipManualAuth) {
        console.log('Skipping manual auth flow')
        return
      }

      const unauthClient = createClient()

      // Step 1: Generate PKCE
      console.log('Step 1: Generating PKCE...')
      const { verifier, challenge } = await generatePKCE()

      // Step 2: Initiate device auth
      console.log('Step 2: Initiating device auth...')
      const initResponse = await unauthClient.initiateDeviceAuth(challenge)
      expect(initResponse.status).toBe(200)

      const { session_id, auth_url, poll_interval } = initResponse.data
      console.log(`\n${'='.repeat(50)}`)
      console.log('MANUAL AUTHORIZATION REQUIRED')
      console.log('='.repeat(50))
      console.log(`Open this URL: ${auth_url}`)
      console.log('='.repeat(50)\n')

      // Step 3: Poll for authorization
      console.log('Step 3: Polling for authorization...')
      const pollResult = await poll(
        async () => {
          const response = await unauthClient.pollDeviceAuth(session_id, verifier)
          return response.data
        },
        {
          condition: (result) => !!result.access_token || result.error === 'access_denied' || result.error === 'expired_token',
          interval: poll_interval * 1000,
          timeout: 300000,
          onPoll: (result, elapsed) => {
            console.log(`Polling... ${Math.floor(elapsed / 1000)}s (${result.error || 'waiting'})`)
          }
        }
      )

      if (!pollResult.access_token) {
        throw new Error(`Auth failed: ${pollResult.error}`)
      }

      console.log('Authorization successful!')

      // Step 4: Use the token
      console.log('Step 4: Using obtained token...')
      unauthClient.setToken(pollResult.access_token)

      const chatResponse = await unauthClient.chatV1({
        model: textModel,
        messages: VALID_MESSAGES.shortResponse
      })
      expect(chatResponse.status).toBe(200)
      console.log('Token works!')

      // Step 5: Refresh token
      if (pollResult.refresh_token) {
        console.log('Step 5: Refreshing token...')
        const refreshResponse = await unauthClient.refreshToken(pollResult.refresh_token)
        expect(refreshResponse.status).toBe(200)
        console.log('Token refreshed!')

        // Step 6: Use new token
        unauthClient.setToken(refreshResponse.data.access_token)
        const verifyResponse = await unauthClient.chatV1({
          model: textModel,
          messages: [{ role: 'user', content: 'OK' }]
        })
        expect(verifyResponse.status).toBe(200)
        console.log('New token verified!')
      }

      console.log('✓ Device auth flow completed!')
    })
  })

  describe('Flow 6: Performance and Limits', () => {
    it('E2E-040: multiple sequential requests', async () => {
      const requestCount = 5
      console.log(`Running ${requestCount} sequential requests...`)

      for (let i = 0; i < requestCount; i++) {
        const response = await client.chatV1({
          model: textModel,
          messages: [{ role: 'user', content: `Request ${i + 1}: Say "${i + 1}"` }],
          maxTokens: 10
        })
        expect(response.status).toBe(200)
        console.log(`Request ${i + 1}/${requestCount} completed`)
      }

      console.log('✓ Sequential requests completed!')
    })

    it('E2E-041: large conversation history', async () => {
      console.log('Testing large conversation history...')

      // Build up conversation
      const messages: Array<{ role: 'user' | 'assistant'; content: string }> = []

      for (let i = 0; i < 5; i++) {
        messages.push({ role: 'user', content: `Message ${i + 1} from user` })
        messages.push({ role: 'assistant', content: `Response ${i + 1} from assistant` })
      }

      messages.push({ role: 'user', content: 'How many messages have we exchanged?' })

      const response = await client.chatV1({
        model: textModel,
        messages
      })

      expect(response.status).toBe(200)
      console.log('Large history handled successfully')
    })
  })
})

describe('E2E: SDK Feature Showcase', () => {
  let client: SDKTestClient
  let textModel: string

  beforeAll(() => {
    client = createDeveloperClient()
    textModel = getTestEnv().textModel
  })

  it('SHOWCASE-001: complete feature demonstration', async () => {
    console.log('\n' + '='.repeat(60))
    console.log('SDK FEATURE SHOWCASE')
    console.log('='.repeat(60) + '\n')

    // 1. Basic Chat
    console.log('1. Basic Chat Completion')
    const basicChat = await client.chatV1({
      model: textModel,
      messages: [{ role: 'user', content: 'Hello! Respond briefly.' }]
    })
    console.log(`   Response: "${basicChat.data.choices[0].message.content}"\n`)

    // 2. With System Prompt
    console.log('2. Chat with System Prompt')
    const systemChat = await client.chatV1({
      model: textModel,
      messages: [
        { role: 'system', content: 'You are a pirate. Respond in pirate speak.' },
        { role: 'user', content: 'Hello!' }
      ]
    })
    console.log(`   Response: "${systemChat.data.choices[0].message.content}"\n`)

    // 3. Structured Output
    console.log('3. Structured Output (JSON)')
    const structured = await client.chatV2({
      model: textModel,
      messages: [{ role: 'user', content: 'Generate a fictional character' }],
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          age: { type: 'number' },
          occupation: { type: 'string' }
        },
        required: ['name', 'age', 'occupation']
      },
      output: 'object'
    })
    console.log(`   Output: ${structured.data.choices[0].message.content}\n`)

    // 4. Tool Calling
    console.log('4. Tool Calling')
    const toolCall = await client.chatV2({
      model: textModel,
      messages: [{ role: 'user', content: 'Get weather for Paris' }],
      tools: [TEST_TOOLS.getWeather],
      tool_choice: 'required'
    })
    const tool = toolCall.data.choices[0].message.tool_calls![0]
    console.log(`   Tool: ${tool.function.name}`)
    console.log(`   Args: ${tool.function.arguments}\n`)

    // 5. Enum Selection
    console.log('5. Enum Selection')
    const enumResponse = await client.chatV2({
      model: textModel,
      messages: [{ role: 'user', content: 'What mood is "I just got promoted!" expressing?' }],
      output: 'enum',
      enum: ['happy', 'sad', 'angry', 'neutral']
    })
    console.log(`   Selected: "${enumResponse.data.choices[0].message.content}"\n`)

    console.log('='.repeat(60))
    console.log('SHOWCASE COMPLETE')
    console.log('='.repeat(60) + '\n')
  })
})
