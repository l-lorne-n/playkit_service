"use client"

import * as React from "react"
import { PlayKitSDK } from "playkit-sdk"

/**
 * AI Studio's "dog-fooding" provider: every panel underneath consumes the
 * same `PlayKitSDK` instance a real developer would construct.
 *
 * - The opaque `dev-{UUID}` token is minted server-side in ai/page.tsx via
 *   `mintPlaygroundToken`. RSC hands it to this client component once per
 *   page load; the SDK uses it as Bearer for every /ai/<gameId>/v2/* call.
 * - SDK is constructed once per (gameId, token) and cached. Re-render of
 *   children does NOT reinstantiate it.
 * - `await sdk.initialize()` is required before client creation; we render
 *   `<Pending />` until ready (typically <100ms for a developer token —
 *   no token exchange step).
 */

interface SDKProviderProps {
  gameId: string
  token: string
  baseURL: string
  children: React.ReactNode
}

const SDKContext = React.createContext<PlayKitSDK | null>(null)

export function SDKProvider({ gameId, token, baseURL, children }: SDKProviderProps) {
  const [sdk, setSdk] = React.useState<PlayKitSDK | null>(null)
  const [error, setError] = React.useState<Error | null>(null)

  React.useEffect(() => {
    let cancelled = false
    const instance = new PlayKitSDK({
      gameId,
      developerToken: token,
      baseURL,
      mode: "browser",
    })
    instance
      .initialize()
      .then(() => {
        if (!cancelled) setSdk(instance)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)))
        }
      })
    return () => {
      cancelled = true
    }
  }, [gameId, token, baseURL])

  if (error) {
    return (
      <div className="p-6 text-sm text-destructive">
        SDK init failed: {error.message}
      </div>
    )
  }
  if (!sdk) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Connecting to PlayKit API…
      </div>
    )
  }
  return <SDKContext.Provider value={sdk}>{children}</SDKContext.Provider>
}

export function useSDK(): PlayKitSDK {
  const ctx = React.useContext(SDKContext)
  if (!ctx) throw new Error("useSDK must be used inside <SDKProvider>")
  return ctx
}

/** Memoized chat client keyed by modelName. */
export function useChatClient(modelName: string | null) {
  const sdk = useSDK()
  return React.useMemo(
    () => (modelName ? sdk.createChatClient(modelName) : null),
    [sdk, modelName],
  )
}

/** Memoized image client keyed by modelName. */
export function useImageClient(modelName: string | null) {
  const sdk = useSDK()
  return React.useMemo(
    () => (modelName ? sdk.createImageClient(modelName) : null),
    [sdk, modelName],
  )
}

/** Memoized transcription client keyed by modelName. */
export function useTranscriptionClient(modelName: string | null) {
  const sdk = useSDK()
  return React.useMemo(
    () => (modelName ? sdk.createTranscriptionClient(modelName) : null),
    [sdk, modelName],
  )
}
