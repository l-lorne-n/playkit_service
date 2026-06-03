#!/usr/bin/env node
/**
 * Admin audit guardrail (Phase 0.2 of the Captain Console professionalisation plan).
 *
 * Captain is a platform-staff back-office: every privileged mutation MUST leave
 * an `admin_actions` row so the `logs` viewer reflects the true audit trail.
 * This script is the invariant that keeps that true as new routes get added.
 *
 * Rule A (ERROR): any `/api/admin/**` route that exports a mutating handler
 *   (POST | PUT | PATCH | DELETE) must call `createAdminAction` or `writeAudit`
 *   in that file. A route may opt out with an explicit, justified marker:
 *       // audit-exempt: <reason>
 *
 * Rule B (ERROR): client code that issues a mutating fetch (method !== GET) to
 *   `/api/admin/...` must instead call a server action (the audited, validated
 *   path). Promoted from warning to error in Phase 2 now that the admin client
 *   surfaces have been migrated.
 *
 * Exit code 1 if any Rule A or Rule B violation remains.
 */

import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const ADMIN_ROOT = fileURLToPath(new URL("..", import.meta.url))
const API_ADMIN_DIR = join(ADMIN_ROOT, "app/api/admin")
const CLIENT_SCAN_DIRS = ["components", "hooks", "app/(captain)"].map((d) =>
  join(ADMIN_ROOT, d),
)

const MUTATING_HANDLER = /export\s+async\s+function\s+(POST|PUT|PATCH|DELETE)\b/g
const AUDIT_CALL = /\b(createAdminAction|writeAudit)\s*\(/
const EXEMPT_MARKER = /\/\/\s*audit-exempt:\s*(.+)/
// fetch("/api/admin/..", { method: "POST" | "PUT" | "PATCH" | "DELETE" })
const CLIENT_MUTATING_FETCH =
  /fetch\(\s*[`'"][^`'"]*\/api\/admin\/[^`'"]*[`'"][\s\S]{0,200}?method:\s*[`'"](POST|PUT|PATCH|DELETE)[`'"]/g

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

// ── Rule A ──────────────────────────────────────────────────────────────────
const ruleAViolations = []
let auditedCount = 0
for (const file of walk(API_ADMIN_DIR)) {
  if (!/route\.ts$/.test(file)) continue
  const src = readFileSync(file, "utf8")
  MUTATING_HANDLER.lastIndex = 0
  const methods = [...src.matchAll(MUTATING_HANDLER)].map((m) => m[1])
  if (methods.length === 0) continue

  const exempt = src.match(EXEMPT_MARKER)
  if (exempt) continue
  if (AUDIT_CALL.test(src)) {
    auditedCount++
    continue
  }
  ruleAViolations.push({
    file: relative(ADMIN_ROOT, file),
    methods: [...new Set(methods)].join("/"),
  })
}

// ── Rule B ──────────────────────────────────────────────────────────────────
const ruleBWarnings = []
for (const dir of CLIENT_SCAN_DIRS) {
  for (const file of walk(dir)) {
    const src = readFileSync(file, "utf8")
    CLIENT_MUTATING_FETCH.lastIndex = 0
    for (const m of src.matchAll(CLIENT_MUTATING_FETCH)) {
      ruleBWarnings.push({ file: relative(ADMIN_ROOT, file), method: m[1] })
    }
  }
}

// ── Report ──────────────────────────────────────────────────────────────────
console.log(`[check:audit] audited mutating routes: ${auditedCount}`)

let failed = false

if (ruleAViolations.length > 0) {
  failed = true
  console.error(
    `\n[check:audit] ERROR — ${ruleAViolations.length} mutating /api/admin route(s) write no audit record:`,
  )
  for (const v of ruleAViolations) console.error(`  ✗ ${v.methods.padEnd(12)} ${v.file}`)
  console.error(
    `\nFix: call createAdminAction(...) after the mutation succeeds, or add\n` +
      `  // audit-exempt: <reason>\nif the route is genuinely non-auditable (e.g. idempotent sync).`,
  )
}

if (ruleBWarnings.length > 0) {
  failed = true
  console.error(
    `\n[check:audit] ERROR — client mutating fetch() to /api/admin (call a server action instead):`,
  )
  for (const w of ruleBWarnings) console.error(`  ✗ ${w.method.padEnd(6)} ${w.file}`)
}

if (failed) process.exit(1)

console.log("[check:audit] OK — all mutating /api/admin routes are audited; no client mutating fetch.")
