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
