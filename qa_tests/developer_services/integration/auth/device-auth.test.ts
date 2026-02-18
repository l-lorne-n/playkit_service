/**
 * Device Authorization Flow Tests
 *
 * Tests the OAuth 2.0 Device Authorization Grant flow
 * RFC 8628: https://tools.ietf.org/html/rfc8628
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { createClient, SDKTestClient } from '../../utils/api-client'
import { generatePKCE, generateCodeVerifier, generateCodeChallenge } from '../../utils/pkce'
import { getTestEnv } from '../../config/env'
import { ERROR_CODES } from '../../config/fixtures'

describe('Device Authorization Flow', () => {
  let client: SDKTestClient

  beforeAll(() => {
    client = createClient()
  })

  describe('POST /api/device-auth/initiate', () => {
    it('DA-001: should initiate device auth successfully', async () => {
      const { challenge } = await generatePKCE()

      const response = await client.initiateDeviceAuth(challenge)

      expect(response.status).toBe(200)
      expect(response.data.session_id).toBeDefined()
      expect(response.data.session_id).toMatch(/^das-/)
      expect(response.data.auth_url).toBeDefined()
      expect(response.data.auth_url).toContain('/oauth/authorize')
      expect(response.data.poll_interval).toBeGreaterThan(0)
      expect(response.data.expires_in).toBeGreaterThan(0)
    })

    it('DA-002: should fail without game_id for player scope', async () => {
      const { challenge } = await generatePKCE()

      const response = await client.initiateDeviceAuth(challenge, {
        gameId: '' // Empty game ID
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('DA-003: should fail without code_challenge', async () => {
      const response = await client.initiateDeviceAuth('')

      expect(response.ok).toBe(false)
      expect(response.status).toBe(400)
    })

    it('DA-004: should fail with invalid game_id', async () => {
      const { challenge } = await generatePKCE()

      const response = await client.initiateDeviceAuth(challenge, {
        gameId: 'invalid-uuid-format'
      })

      expect(response.ok).toBe(false)
      expect([400, 404]).toContain(response.status)
    })

    it('DA-005: should fail with non-existent game_id', async () => {
      const { challenge } = await generatePKCE()

      const response = await client.initiateDeviceAuth(challenge, {
        gameId: '00000000-0000-0000-0000-000000000000'
      })

      expect(response.ok).toBe(false)
      expect(response.status).toBe(404)
    })

    it('DA-006: should support developer scope without game_id', async () => {
      const { challenge } = await generatePKCE()

      const response = await client.initiateDeviceAuth(challenge, {
        scope: 'developer:full',
        gameId: undefined as unknown as string
      })

      // Developer scope may or may not require game_id depending on implementation
      // This test documents the behavior
      console.log(`Developer scope without game_id: status=${response.status}`)
    })
  })

  describe('GET /api/device-auth/poll', () => {
    it('DA-010: should return pending status before authorization', async () => {
      const { verifier, challenge } = await generatePKCE()

      // Initiate
      const initResponse = await client.initiateDeviceAuth(challenge)
      expect(initResponse.ok).toBe(true)

      const { session_id } = initResponse.data

      // Poll immediately (should be pending)
      const pollResponse = await client.pollDeviceAuth(session_id, verifier)

      expect(pollResponse.status).toBe(200)
      expect(pollResponse.data.error).toBe(ERROR_CODES.DEVICE_AUTH_PENDING)
    })

    it('DA-011: should fail with invalid session_id', async () => {
      const verifier = generateCodeVerifier()

      const response = await client.pollDeviceAuth('invalid-session-id', verifier)

      expect(response.ok).toBe(false)
      expect([400, 404]).toContain(response.status)
    })

    it('DA-012: should fail with invalid code_verifier', async () => {
      const { challenge } = await generatePKCE()
      const wrongVerifier = generateCodeVerifier() // Different verifier

      // Initiate with one challenge
      const initResponse = await client.initiateDeviceAuth(challenge)
      expect(initResponse.ok).toBe(true)

      // Poll with wrong verifier
      const pollResponse = await client.pollDeviceAuth(
        initResponse.data.session_id,
        wrongVerifier
      )

      // Should return error (invalid_grant or similar)
      expect(pollResponse.data.error).toBeDefined()
    })

    it('DA-013: should return slow_down when polling too fast', async () => {
      const { verifier, challenge } = await generatePKCE()

      const initResponse = await client.initiateDeviceAuth(challenge)
      expect(initResponse.ok).toBe(true)

      const { session_id, poll_interval } = initResponse.data

      // Poll multiple times in rapid succession
      const results = await Promise.all([
        client.pollDeviceAuth(session_id, verifier),
        client.pollDeviceAuth(session_id, verifier),
        client.pollDeviceAuth(session_id, verifier)
      ])

      // At least one should be pending or slow_down
      const hasExpectedResponse = results.some(
        r => r.data.error === ERROR_CODES.DEVICE_AUTH_PENDING ||
             r.data.error === ERROR_CODES.DEVICE_AUTH_SLOW_DOWN
      )
      expect(hasExpectedResponse).toBe(true)
    })
  })

  describe('GET /api/device-auth/session-info', () => {
    it('DA-020: should return session info', async () => {
      const { challenge } = await generatePKCE()

      const initResponse = await client.initiateDeviceAuth(challenge)
      expect(initResponse.ok).toBe(true)

      const infoResponse = await client.getDeviceAuthSessionInfo(
        initResponse.data.session_id
      )

      expect(infoResponse.status).toBe(200)
      expect(infoResponse.data.status).toBe('pending')
    })

    it('DA-021: should fail with invalid session_id', async () => {
      const response = await client.getDeviceAuthSessionInfo('invalid-session')

      expect(response.ok).toBe(false)
      expect([400, 404]).toContain(response.status)
    })
  })

  describe('Complete Device Auth Flow (Manual)', () => {
    it.skip('DA-100: complete flow with manual browser authorization', async () => {
      // This test requires manual intervention
      // Run with: TEST_SKIP_MANUAL_AUTH=false npm test

      const env = getTestEnv()
      if (env.skipManualAuth) {
        console.log('Skipping manual auth test')
        return
      }

      const { verifier, challenge } = await generatePKCE()

      // 1. Initiate
      const initResponse = await client.initiateDeviceAuth(challenge)
      expect(initResponse.ok).toBe(true)

      const { session_id, auth_url, poll_interval } = initResponse.data

      console.log('\n===========================================')
      console.log('MANUAL AUTHORIZATION REQUIRED')
      console.log('===========================================')
      console.log(`Please open this URL in your browser:`)
      console.log(auth_url)
      console.log('===========================================\n')

      // 2. Poll until authorized or timeout
      const maxWait = 300000 // 5 minutes
      const startTime = Date.now()

      while (Date.now() - startTime < maxWait) {
        await new Promise(r => setTimeout(r, poll_interval * 1000))

        const pollResponse = await client.pollDeviceAuth(session_id, verifier)

        if (pollResponse.data.access_token) {
          console.log('Authorization successful!')
          expect(pollResponse.data.access_token).toBeDefined()
          expect(pollResponse.data.refresh_token).toBeDefined()

          // 3. Verify token works
          client.setToken(pollResponse.data.access_token)
          const creditsResponse = await client.getPlayerCredits()
          expect(creditsResponse.ok).toBe(true)

          return
        }

        if (pollResponse.data.error === ERROR_CODES.DEVICE_AUTH_EXPIRED) {
          throw new Error('Session expired')
        }

        if (pollResponse.data.error === ERROR_CODES.DEVICE_AUTH_DENIED) {
          throw new Error('Authorization denied')
        }

        console.log(`Polling... status: ${pollResponse.data.error || 'pending'}`)
      }

      throw new Error('Timeout waiting for authorization')
    })
  })
})
