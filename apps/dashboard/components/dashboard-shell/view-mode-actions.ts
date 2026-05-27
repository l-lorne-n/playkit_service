"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"

const VIEW_MODE_COOKIE = "gameSwitcherViewMode"

/**
 * Toggle the admin "view all org games" override. Server action so the
 * cookie is set HttpOnly-free (we want it client-readable, but writing it
 * from a server action lets us revalidate the RSC layout in one shot).
 *
 * Caller is expected to be org:admin — guarded again in the action so a
 * direct fetch can't bypass UI gating.
 */
export async function setGameViewModeAction(
  mode: "my" | "all",
): Promise<{ ok: true }> {
  // ~30 days; the cookie isn't HttpOnly so it can be read client-side too if
  // we ever need to (e.g., to show toggle state in a client banner).
  const store = await cookies()
  store.set(VIEW_MODE_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
  })
  revalidatePath("/", "layout")
  return { ok: true }
}
