import type { ReactNode } from "react"
import { CardAuth, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"

interface AuthShellProps {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Optional footer row (e.g. "No account? Sign up"). */
  footer?: ReactNode
}

/**
 * Shared shell for the authenticator sign-in / sign-up screens. Centered card on
 * a soft gradient, PlayKit wordmark at the top. Styling uses the account design
 * tokens (shadcn HSL vars) so it matches the rest of the authenticator.
 */
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-gradient-to-br from-slate-50 via-blue-50/50 to-white">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-80 h-80 bg-blue-100/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-80 h-80 bg-purple-100/30 rounded-full blur-3xl" />
      </div>
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="text-lg font-semibold tracking-tight text-foreground">PlayKit</span>
        </div>
        <CardAuth className="shadow-2xl">
          <CardHeader className="space-y-1 text-center">
            <CardTitle className="text-2xl font-bold">{title}</CardTitle>
            {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
          </CardHeader>
          <CardContent>{children}</CardContent>
        </CardAuth>
        {footer ? (
          <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </div>
    </div>
  )
}
