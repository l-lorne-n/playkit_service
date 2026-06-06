#!/usr/bin/env node
/**
 * Admin architecture guardrail.
 *
 * The captain console mutates exclusively through server actions
 * (app/(captain)/*\/_actions.ts), which audit via `withAudit`. The legacy
 * `/api/admin/**` route layer was retired (it duplicated those actions and was
 * orphaned). This guardrail keeps that true:
 *
 *   Rule A (ERROR): no `app/api/admin/**` route files may exist — re-adding an
 *     admin API route means a second, un-audited mutation path. Use a server
 *     action instead.
 *   Rule B (ERROR): no client code may `fetch("/api/admin/...")` — reads and
 *     writes both go through server actions / RSC loaders.
 *
 * Exit code 1 on any violation.
 */

import { readdirSync, readFileSync, statSync, existsSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ADMIN_ROOT = fileURLToPath(new URL("..", import.meta.url))
const API_ADMIN_DIR = join(ADMIN_ROOT, "app/api/admin")
const CLIENT_SCAN_DIRS = ["components", "hooks", "app/(captain)"].map((d) =>
  join(ADMIN_ROOT, d),
)

const ADMIN_FETCH = /fetch\(\s*[`'"][^`'"]*\/api\/admin\//

function walk(dir) {
  let out = []
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) out = out.concat(walk(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

let failed = false

// ── Rule A: no admin API routes ───────────────────────────────────────────
if (existsSync(API_ADMIN_DIR)) {
  const routes = walk(API_ADMIN_DIR).filter((f) => /route\.ts$/.test(f))
  if (routes.length > 0) {
    failed = true
    console.error(
      `[check:audit] ERROR — the /api/admin route layer is retired; ${routes.length} route(s) re-introduced:`,
    )
    for (const r of routes) console.error(`  ✗ ${relative(ADMIN_ROOT, r)}`)
    console.error(`\nMove this logic into a server action under app/(captain)/<feature>/_actions.ts.`)
  }
}

// ── Rule B: no client fetch to /api/admin ─────────────────────────────────
const fetchHits = []
for (const dir of CLIENT_SCAN_DIRS) {
  for (const file of walk(dir)) {
    const src = readFileSync(file, "utf8")
    if (ADMIN_FETCH.test(src)) fetchHits.push(relative(ADMIN_ROOT, file))
  }
}
if (fetchHits.length > 0) {
  failed = true
  console.error(
    `\n[check:audit] ERROR — client fetch() to /api/admin (use a server action):`,
  )
  for (const f of fetchHits) console.error(`  ✗ ${f}`)
}

if (failed) process.exit(1)

console.log(
  "[check:audit] OK — no /api/admin routes; all admin mutations go through audited server actions.",
)
