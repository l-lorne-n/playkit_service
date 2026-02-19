// Stub for next/server used by @playkit/db
// In webhook context, after() just executes the callback immediately
export function after(callback: () => Promise<void> | void): void {
  Promise.resolve(callback()).catch((err) => {
    console.error("[webhook] after() callback error:", err)
  })
}
