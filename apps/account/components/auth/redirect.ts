/**
 * Open-redirect guard for the authenticator.
 *
 * When the hosted Clerk `<SignIn/>` handled `?redirect_url=`, it validated the
 * target before navigating. Our custom form now owns that responsibility — a
 * raw `router.push(redirect_url)` would be an open redirect. We only honor:
 *   - relative paths on this origin ("/foo", but not protocol-relative "//evil")
 *   - absolute URLs whose host is the authenticator itself or a *.playkit.ai
 *     property (the same trust boundary as ClerkProvider.allowedRedirectOrigins)
 * Anything else falls back to `/`.
 */
const ALLOWED_HOST_SUFFIX = ".playkit.ai"
const ALLOWED_HOSTS = new Set(["playkit.ai"])

function isAllowedHost(host: string): boolean {
  const h = host.toLowerCase()
  if (ALLOWED_HOSTS.has(h)) return true
  if (h.endsWith(ALLOWED_HOST_SUFFIX)) return true
  // Local development across ports.
  if (h === "localhost" || h.startsWith("localhost:") || h === "127.0.0.1" || h.startsWith("127.0.0.1:")) {
    return true
  }
  return false
}

/**
 * Server-safe target for an already-signed-in visitor who lands on the
 * authenticator. Honors a `redirect_url` within the playkit.ai trust boundary;
 * otherwise sends them to the marketing site. Never uses `window` (runs on the
 * server). The authenticator hosts no app of its own, so an unusable/missing
 * target falls back to playkit.ai rather than `/`.
 */
const SIGNED_IN_FALLBACK = "https://playkit.ai"

export function resolveSignedInTarget(raw: string | null | undefined): string {
  if (!raw) return SIGNED_IN_FALLBACK
  const value = raw.trim()
  if (!value) return SIGNED_IN_FALLBACK
  if (value.startsWith("/") && !value.startsWith("//")) return value
  try {
    const url = new URL(value)
    if ((url.protocol === "https:" || url.protocol === "http:") && isAllowedHost(url.hostname)) {
      return url.toString()
    }
  } catch {
    // fall through
  }
  return SIGNED_IN_FALLBACK
}

export function safeRedirectUrl(raw: string | null | undefined): string {
  if (!raw) return "/"
  const value = raw.trim()
  if (!value) return "/"

  // Relative path on this origin. Reject protocol-relative ("//host") which the
  // browser treats as absolute.
  if (value.startsWith("/") && !value.startsWith("//")) return value

  try {
    // Resolve against the current origin so absolute and same-origin URLs both parse.
    const base = typeof window !== "undefined" ? window.location.origin : "https://authenticator.playkit.ai"
    const url = new URL(value, base)
    if (url.protocol !== "https:" && url.protocol !== "http:") return "/"
    if (typeof window !== "undefined" && url.origin === window.location.origin) {
      return url.pathname + url.search + url.hash
    }
    if (isAllowedHost(url.hostname)) return url.toString()
  } catch {
    // fall through
  }
  return "/"
}
