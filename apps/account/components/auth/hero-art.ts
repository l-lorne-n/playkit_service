/**
 * Key-art images shown on the left panel of the authenticator split layout.
 * For now these are a handful of sample game covers picked at random per page
 * load; later this can be swapped for the actual requesting game's uploaded art.
 */
export const HERO_ART = [
  "/sample-art/hamlet.png",
  "/sample-art/westward.png",
  "/sample-art/rules.png",
  "/sample-art/debate.png",
  "/sample-art/evolution.jpg",
] as const

/** Pick a random hero art. Call on the server (page) and pass down as a prop so
 *  the server and client renders agree (no hydration mismatch). */
export function randomHeroArt(): string {
  return HERO_ART[Math.floor(Math.random() * HERO_ART.length)]
}
