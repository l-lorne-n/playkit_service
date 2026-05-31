import type { ReactNode } from "react"
import Image from "next/image"
import { cn } from "@playkit/ui"

/**
 * Shared chrome for every authenticator surface (sign-in, sign-up, OAuth
 * consent, device-auth, errors). One centered column on a soft neutral
 * background with the PlayKit wordmark on top — so login, registration and the
 * consent screens all read as the same product. Pair with `AuthCard` for the
 * panel itself.
 */
export function AuthScreen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-muted/40 to-background px-4 py-10">
      <div className={cn("w-full max-w-[400px]", className)}>
        <div className="mb-8 flex justify-center">
          <Image
            src="/logo-full-dark.png"
            alt="PlayKit"
            width={200}
            height={23}
            priority
            className="h-6 w-auto"
          />
        </div>
        {children}
      </div>
    </div>
  )
}

/** Rounded, softly bordered panel. No internal padding helpers — pass content directly. */
export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-border/60 bg-card shadow-sm", className)}>
      {children}
    </div>
  )
}
