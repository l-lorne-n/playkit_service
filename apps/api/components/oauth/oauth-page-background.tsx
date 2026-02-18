/**
 * UI Enhancement: OAuth page background with gradient effects
 * Borrowed from Lobe-Chat visual style
 */

export function OAuthPageBackground() {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none bg-gradient-to-br from-slate-50 via-blue-50/30 to-white dark:from-slate-950 dark:via-blue-950/20 dark:to-slate-900">
      {/* Top-left gradient orb */}
      <div
        className="absolute -top-40 -left-40 w-96 h-96 bg-blue-100/40 dark:bg-blue-900/20 rounded-full blur-3xl"
        aria-hidden="true"
      />

      {/* Bottom-right gradient orb */}
      <div
        className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-100/40 dark:bg-purple-900/20 rounded-full blur-3xl"
        aria-hidden="true"
      />

      {/* Center subtle glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-gradient-radial from-primary/5 to-transparent rounded-full"
        aria-hidden="true"
      />
    </div>
  )
}
