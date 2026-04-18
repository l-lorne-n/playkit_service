/**
 * Studio scope helpers — shared between server and client.
 *
 * The dashboard's `(studio)` shell carries a two-level scope in the URL:
 *
 *   ?project=<titleId>&build=<gameId>
 *
 * These keys are stable and used everywhere (ai page, configure pages, etc.).
 * The helpers below are pure, have no framework deps, and are safe to import
 * from server components, client components, and route handlers alike.
 */

export const SCOPE_PROJECT_KEY = "project"
export const SCOPE_BUILD_KEY = "build"

/** Fully-resolved scope carried through the dashboard shell. */
export type StudioScope = {
  /** `titles.id`. Backed by the `title` schema; surfaced as "Project" in UI. */
  projectId: string
  /** `games.id`. May be null when the project has no builds yet. */
  buildId: string | null
}

/**
 * Source type for {@link parseScope}. Accepts either a web `URLSearchParams`
 * (what the Next.js `useSearchParams()` hook returns) or a plain record — the
 * shape server components receive via the `searchParams` page prop.
 */
export type ScopeSource =
  | URLSearchParams
  | ReadonlyURLSearchParamsLike
  | Record<string, string | string[] | undefined>

/** Minimal `URLSearchParams` surface. Matches Next's ReadonlyURLSearchParams. */
export interface ReadonlyURLSearchParamsLike {
  get(name: string): string | null
}

function readKey(source: ScopeSource, key: string): string | undefined {
  if (typeof (source as ReadonlyURLSearchParamsLike).get === "function") {
    const raw = (source as ReadonlyURLSearchParamsLike).get(key)
    return raw === null ? undefined : raw
  }
  const record = source as Record<string, string | string[] | undefined>
  const raw = record[key]
  if (Array.isArray(raw)) return raw[0]
  return raw
}

/**
 * Extract the scope from a URLSearchParams or a searchParams record.
 *
 * Returns `Partial<StudioScope>` because the URL may carry either, both, or
 * neither key. Empty strings are treated as absent.
 */
export function parseScope(source: ScopeSource): Partial<StudioScope> {
  const projectId = readKey(source, SCOPE_PROJECT_KEY)?.trim()
  const buildId = readKey(source, SCOPE_BUILD_KEY)?.trim()
  const out: Partial<StudioScope> = {}
  if (projectId) out.projectId = projectId
  if (buildId) out.buildId = buildId
  return out
}

/**
 * Build a URL (path + query string) that carries the given scope.
 *
 * - Unset scope keys are omitted from the query entirely (so legacy links like
 *   `/sdk` stay clean when they don't need scope).
 * - `extra` entries are layered on top of scope keys; they can override or add.
 * - `pathname` is returned verbatim, no trailing slash mutation.
 */
export function buildScopeUrl(
  pathname: string,
  scope: Partial<StudioScope>,
  extra?: Record<string, string | null | undefined>,
): string {
  const params = new URLSearchParams()
  if (scope.projectId) params.set(SCOPE_PROJECT_KEY, scope.projectId)
  if (scope.buildId) params.set(SCOPE_BUILD_KEY, scope.buildId)
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value === null || value === undefined || value === "") {
        params.delete(key)
      } else {
        params.set(key, value)
      }
    }
  }
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}

/**
 * Merge a fetched projects-with-builds list with a (potentially stale) scope
 * from the URL, producing the scope that should actually render.
 *
 * Rules:
 *   1. If requested projectId exists → keep it. Otherwise fall back to the
 *      first project in the list.
 *   2. If requested buildId exists under the resolved project → keep it.
 *      Otherwise fall back to the project's first build, or null.
 *
 * Returns `null` when the owner has no projects at all.
 */
export function resolveScope(
  projects: ReadonlyArray<{
    id: string
    builds: ReadonlyArray<{ id: string }>
  }>,
  requested: Partial<StudioScope>,
): StudioScope | null {
  if (projects.length === 0) return null

  const requestedProject = requested.projectId
    ? projects.find((p) => p.id === requested.projectId)
    : undefined
  const project = requestedProject ?? projects[0]

  const requestedBuild = requested.buildId
    ? project.builds.find((b) => b.id === requested.buildId)
    : undefined
  const build =
    requestedBuild ?? (project.builds.length > 0 ? project.builds[0] : null)

  return {
    projectId: project.id,
    buildId: build ? build.id : null,
  }
}
