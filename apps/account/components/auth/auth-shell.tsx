import type { ReactNode } from "react"
import Image from "next/image"

interface AuthShellProps {
  /** Left key-art image (random game cover, chosen on the server). */
  artSrc: string
  /** Hero headline + sub copy on the art panel (varies by redirect audience). */
  heroTitle: ReactNode
  heroDesc: ReactNode
  /** Form column heading + subtitle. */
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  /** Optional footer row (e.g. "No account? Sign up"). */
  footer?: ReactNode
}

/**
 * Split layout for the standalone sign-in / sign-up screens: a full-bleed game
 * art panel with hero copy on the left (desktop only), and the form column on
 * the right. Collapses to a single centered column on mobile. Square corners
 * and design tokens match the rest of the product (dashboard `--radius: 0`).
 */
export function AuthShell({ artSrc, heroTitle, heroDesc, title, subtitle, children, footer }: AuthShellProps) {
  return (
    // The shell is pinned to the viewport: the key-art panel never scrolls;
    // only the form column scrolls when its content exceeds the viewport.
    <div className="flex h-svh overflow-hidden bg-background">
      {/* Key art — desktop only, fixed to viewport height */}
      <div className="relative hidden w-[44%] max-w-[600px] shrink-0 overflow-hidden lg:block">
        <Image src={artSrc} alt="" fill priority sizes="44vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25" />
        <div className="absolute inset-x-0 bottom-0 p-10">
          <h2 className="text-3xl font-bold tracking-tight text-white drop-shadow">{heroTitle}</h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/75">{heroDesc}</p>
        </div>
      </div>

      {/* Form column — the only scroll container */}
      <div className="flex-1 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center px-5 py-12">
          <div className="w-full max-w-[340px]">
          <div className="mb-9 flex justify-center lg:justify-start">
            <Image src="/logo-full-dark.png" alt="PlayKit" width={200} height={23} priority className="h-6 w-auto" />
          </div>
          <div className="mb-7 text-center lg:text-left">
            <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-foreground">{title}</h1>
            {subtitle ? <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p> : null}
          </div>
          {children}
          {footer ? (
            <div className="mt-7 text-center text-sm text-muted-foreground lg:text-left">{footer}</div>
          ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
