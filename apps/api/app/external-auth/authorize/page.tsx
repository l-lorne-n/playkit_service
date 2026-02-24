"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useAuth, SignIn } from "@clerk/nextjs"

/**
 * /external-auth/authorize
 *
 * Popup page for JS SDK's ExternalAuthFlowManager.
 * Flow:
 * 1. SDK opens this page as a popup with PKCE params
 * 2. User authenticates via Clerk
 * 3. Page creates session + authorizes via API
 * 4. Page sends postMessage back to opener with authorization code
 */
export default function ExternalAuthorizePage() {
  return (
    <Suspense fallback={<div style={styles.container}><div style={styles.card}><p style={styles.text}>Loading...</p></div></div>}>
      <ExternalAuthorizeContent />
    </Suspense>
  )
}

function ExternalAuthorizeContent() {
  const searchParams = useSearchParams()
  const { isLoaded, isSignedIn } = useAuth()
  const [status, setStatus] = useState<"loading" | "authenticating" | "consenting" | "authorizing" | "done" | "error">("loading")
  const [error, setError] = useState("")
  const [gameInfo, setGameInfo] = useState<{ name: string; icon: string | null } | null>(null)

  const gameId = searchParams.get("game_id")
  const codeChallenge = searchParams.get("code_challenge")
  const codeChallengeMethod = searchParams.get("code_challenge_method") || "S256"
  const state = searchParams.get("state")
  const origin = searchParams.get("origin")

  // Fetch game info on mount
  useEffect(() => {
    if (!gameId) return
    fetch(`/api/external-auth/game-info?game_id=${gameId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setGameInfo(data) })
      .catch(() => {})
  }, [gameId])

  // Handle auth state changes
  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) {
      setStatus("authenticating")
    } else {
      setStatus("consenting")
    }
  }, [isLoaded, isSignedIn])

  const sendPostMessage = (data: Record<string, unknown>) => {
    if (window.opener && origin) {
      window.opener.postMessage({ type: "external_auth_callback", ...data }, origin)
    }
  }

  const handleConsent = async () => {
    if (!gameId || !codeChallenge) {
      setError("Missing required parameters")
      return
    }

    setStatus("authorizing")
    try {
      const response = await fetch("/api/external-auth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game_id: gameId,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          scope: "player:play",
        }),
      })

      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error_description || "Authorization failed")
      }

      const { session_id } = await response.json()

      // Send code back to opener via postMessage
      sendPostMessage({ code: session_id, state })
      setStatus("done")

      // Close popup after short delay
      setTimeout(() => window.close(), 500)
    } catch (err: any) {
      setError(err.message || "Authorization failed")
      sendPostMessage({ error: "server_error", error_description: err.message, state })
      setStatus("error")
    }
  }

  const handleCancel = () => {
    sendPostMessage({ error: "access_denied", error_description: "User cancelled", state })
    window.close()
  }

  // Validation
  if (!gameId || !codeChallenge || !state) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <h2 style={styles.title}>Invalid Request</h2>
          <p style={styles.text}>Missing required parameters.</p>
        </div>
      </div>
    )
  }

  // Loading
  if (status === "loading") {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <p style={styles.text}>Loading...</p>
        </div>
      </div>
    )
  }

  // Clerk sign-in
  if (status === "authenticating") {
    return (
      <div style={styles.container}>
        <SignIn
          routing="hash"
          afterSignInUrl={typeof window !== "undefined" ? window.location.href : undefined}
        />
      </div>
    )
  }

  // Done
  if (status === "done") {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <p style={styles.text}>Authorization complete. This window will close automatically.</p>
        </div>
      </div>
    )
  }

  // Error
  if (status === "error") {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <h2 style={styles.title}>Error</h2>
          <p style={{ ...styles.text, color: "#dc2626" }}>{error}</p>
          <button style={styles.secondaryButton} onClick={() => window.close()}>Close</button>
        </div>
      </div>
    )
  }

  // Consent screen
  return (
    <div style={styles.container}>
      <div style={styles.card}>
        {gameInfo?.icon && (
          <img src={gameInfo.icon} alt="" style={styles.icon} />
        )}
        <h2 style={styles.title}>{gameInfo?.name || "Game"}</h2>
        <p style={styles.text}>This game is requesting access to your PlayKit account.</p>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "16px", width: "100%" }}>
          <button
            style={styles.primaryButton}
            onClick={handleConsent}
            disabled={status === "authorizing"}
          >
            {status === "authorizing" ? "Authorizing..." : "Allow"}
          </button>
          <button style={styles.secondaryButton} onClick={handleCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    minHeight: "100vh",
    alignItems: "center",
    justifyContent: "center",
    background: "#f5f5f5",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    padding: "16px",
  },
  card: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    padding: "32px",
    maxWidth: "360px",
    width: "100%",
    textAlign: "center" as const,
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
  },
  icon: {
    width: "64px",
    height: "64px",
    marginBottom: "16px",
  },
  title: {
    fontSize: "18px",
    fontWeight: 600,
    margin: "0 0 8px",
    color: "#171717",
  },
  text: {
    fontSize: "14px",
    color: "#666",
    margin: "0",
    lineHeight: 1.5,
  },
  primaryButton: {
    width: "100%",
    padding: "10px 16px",
    background: "#171717",
    color: "white",
    border: "none",
    fontSize: "14px",
    fontWeight: 500,
    cursor: "pointer",
  },
  secondaryButton: {
    width: "100%",
    padding: "10px 16px",
    background: "transparent",
    color: "#666",
    border: "1px solid #e5e7eb",
    fontSize: "14px",
    fontWeight: 500,
    cursor: "pointer",
  },
}
