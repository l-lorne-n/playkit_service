/**
 * PKCE (Proof Key for Code Exchange) Implementation
 * RFC 7636: https://tools.ietf.org/html/rfc7636
 *
 * PKCE protects against authorization code interception attacks
 * by requiring clients to prove they initiated the auth request.
 */

/**
 * Base64-URL encode a buffer (without padding)
 */
function base64URLEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const binary = String.fromCharCode(...bytes);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Generate a cryptographically random code verifier
 * @returns A random string of 43-128 characters
 */
export function generateCodeVerifier(): string {
  const array = new Uint8Array(32); // 32 bytes = 43 base64url chars
  crypto.getRandomValues(array);
  return base64URLEncode(array.buffer);
}

/**
 * Generate a code challenge from a verifier using SHA-256
 * @param verifier The code verifier
 * @returns Promise resolving to the base64url-encoded SHA-256 hash
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return base64URLEncode(hash);
}

/**
 * Verify that a code verifier matches a code challenge
 * @param verifier The code verifier to verify
 * @param challenge The expected code challenge
 * @returns Promise resolving to true if valid, false otherwise
 */
export async function verifyCodeChallenge(
  verifier: string,
  challenge: string
): Promise<boolean> {
  try {
    const computed = await generateCodeChallenge(verifier);
    return computed === challenge;
  } catch (error) {
    console.error('[PKCE] Verification error:', error);
    return false;
  }
}

/**
 * Generate both verifier and challenge at once (convenience function)
 * @returns Promise resolving to { verifier, challenge }
 */
export async function generatePKCE(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  return { verifier, challenge };
}
