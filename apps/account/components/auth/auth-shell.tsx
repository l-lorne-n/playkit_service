import type { ReactNode } from "react"
import { AuthScreen, AuthCard } from "./auth-card"

interface AuthShellProps {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Optional footer row (e.g. "No account? Sign up"). */
  footer?: ReactNode
}

/**
 * Shell for the standalone sign-in / sign-up screens: a centered title +
 * subtitle above the form, with an optional footer link below the card. Built
 * on the shared `AuthScreen`/`AuthCard` chrome so it matches the OAuth and
 * device-auth surfaces.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <AuthScreen>
      <AuthCard className="p-7 sm:p-8">
        <div className="mb-7 space-y-1.5 text-center">
          <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-foreground">
            {title}
          </h1>
          {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
        {children}
      </AuthCard>
      {footer ? (
        <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
      ) : null}
    </AuthScreen>
  )
}
