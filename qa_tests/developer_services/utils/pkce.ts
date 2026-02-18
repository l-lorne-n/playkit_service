/**
 * PKCE (Proof Key for Code Exchange) Implementation
 * RFC 7636: https://tools.ietf.org/html/rfc7636
 *
 * Used for Device Authorization Flow
 */
import { webcrypto } from 'crypto'

// Use Node.js webcrypto for compatibility
const crypto = webcrypto as unknown as Crypto

/**
 * Base64-URL encode a buffer (without padding)
 */
function base64URLEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const binary = String.fromCharCode(...bytes)
  return Buffer.from(binary, 'binary')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

/**
 * Generate a cryptographically random code verifier
 * @returns A random string of 43 characters
 */
export function generateCodeVerifier(): string {
  const array = new Uint8Array(32) // 32 bytes = 43 base64url chars
  crypto.getRandomValues(array)
  return base64URLEncode(array.buffer)
}

/**
 * Generate a code challenge from a verifier using SHA-256
 * @param verifier The code verifier
 * @returns Promise resolving to the base64url-encoded SHA-256 hash
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(verifier)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return base64URLEncode(hash)
}

/**
 * Generate both verifier and challenge at once
 * @returns Promise resolving to { verifier, challenge }
 */
export async function generatePKCE(): Promise<{
  verifier: string
  challenge: string
}> {
  const verifier = generateCodeVerifier()
  const challenge = await generateCodeChallenge(verifier)
  return { verifier, challenge }
}
