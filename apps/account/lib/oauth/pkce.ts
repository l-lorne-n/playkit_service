/**
 * PKCE (Proof Key for Code Exchange) Implementation
 * RFC 7636: https://tools.ietf.org/html/rfc7636
 */

function base64URLEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const binary = String.fromCharCode(...bytes)
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

export function generateCodeVerifier(): string {
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  return base64URLEncode(array.buffer)
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(verifier)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return base64URLEncode(hash)
}

export async function verifyCodeChallenge(
  verifier: string,
  challenge: string
): Promise<boolean> {
  try {
    const computed = await generateCodeChallenge(verifier)
    return computed === challenge
  } catch (error) {
    console.error('[PKCE] Verification error:', error)
    return false
  }
}

export async function generatePKCE(): Promise<{ verifier: string; challenge: string }> {
  const verifier = generateCodeVerifier()
  const challenge = await generateCodeChallenge(verifier)
  return { verifier, challenge }
}
