/**
 * OAuth Redirect URI Validation
 * Validates redirect URIs for security
 */

/**
 * Validate a redirect URI for OAuth authorization
 * @param uri The redirect URI to validate
 * @returns true if valid, false otherwise
 */
export function validateRedirectUri(uri: string): boolean {
  if (!uri || typeof uri !== 'string') {
    return false;
  }

  // Special case: postmessage mode for popup flows
  if (isPostMessageMode(uri)) {
    return true;
  }

  try {
    const url = new URL(uri);

    // Allowed protocols
    const allowedProtocols = ['https:', 'http:', 'agentland:', 'playkit:'];
    if (!allowedProtocols.includes(url.protocol)) {
      console.warn('[OAuth] Invalid redirect URI protocol:', url.protocol);
      return false;
    }

    // HTTP only allowed for localhost (development)
    if (url.protocol === 'http:') {
      const isLocalhost =
        url.hostname === 'localhost' ||
        url.hostname === '127.0.0.1' ||
        url.hostname.startsWith('192.168.') ||
        url.hostname.startsWith('10.') ||
        url.hostname.endsWith('.local');

      if (!isLocalhost) {
        console.warn('[OAuth] HTTP redirect URI only allowed for localhost:', url.hostname);
        return false;
      }
    }

    // Custom schemes (agentland://, playkit://) are always allowed
    // This supports native apps and Unity clients

    return true;
  } catch (error) {
    console.warn('[OAuth] Invalid redirect URI format:', uri, error);
    return false;
  }
}

/**
 * Check if this is a postmessage-based redirect (for popup flows)
 * @param redirectUri The redirect URI
 * @returns true if postmessage mode
 */
export function isPostMessageMode(redirectUri: string): boolean {
  // Standard postmessage indicators
  return (
    redirectUri === 'postmessage' ||
    redirectUri === 'urn:ietf:wg:oauth:2.0:oob' ||
    redirectUri === 'urn:ietf:wg:oauth:2.0:oob:auto'
  );
}

/**
 * Build a redirect URL with query parameters
 * Note: For postmessage mode, params should be sent directly via postMessage
 * instead of building a URL
 *
 * @param baseUri The base redirect URI
 * @param params Query parameters to add
 * @returns Full redirect URL
 */
export function buildRedirectUri(
  baseUri: string,
  params: Record<string, string>
): string {
  try {
    const url = new URL(baseUri);

    // Add parameters
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value);
      }
    });

    return url.toString();
  } catch (error) {
    console.error('[OAuth] Failed to build redirect URI:', error);
    throw new Error('Invalid redirect URI');
  }
}

/**
 * Extract origin from redirect URI (for CORS validation)
 * @param redirectUri The redirect URI
 * @returns Origin (e.g., https://example.com)
 */
export function getRedirectOrigin(redirectUri: string): string | null {
  if (isPostMessageMode(redirectUri)) {
    return null; // No specific origin for postmessage
  }

  try {
    const url = new URL(redirectUri);
    return url.origin;
  } catch {
    return null;
  }
}
