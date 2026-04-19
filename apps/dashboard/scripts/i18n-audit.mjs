#!/usr/bin/env node
/**
 * i18n audit script — scans source files for translation key usage,
 * compares against message JSON files, and reports missing keys.
 *
 * Usage:  node scripts/i18n-audit.mjs [--fix]
 *
 *   --fix   Auto-fill missing keys from the old stable project,
 *           or insert "[TODO]" placeholders for manual translation.
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "..")

const LOCALES = ["en", "zh-CN", "zh-TW"]
const MSG_DIR = path.join(ROOT, "messages")
const OLD_PROJECT_PATH = "/Users/cnzang/Developer/PlayKit-DeveloperPortal/developer_services/messages"

const FIX_MODE = process.argv.includes("--fix")

// ── Helpers ────────────────────────────────────────────────────────────

function loadJson(p) { return JSON.parse(fs.readFileSync(p, "utf8")) }

function flattenKeys(obj, prefix = "") {
  const keys = []
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full))
    } else {
      keys.push(full)
    }
  }
  return keys
}

function getNestedValue(obj, keyPath) {
  let cur = obj
  for (const p of keyPath.split(".")) {
    if (cur == null || typeof cur !== "object") return undefined
    cur = cur[p]
  }
  return cur
}

function setNestedValue(obj, keyPath, value) {
  const parts = keyPath.split(".")
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") cur[parts[i]] = {}
    cur = cur[parts[i]]
  }
  cur[parts[parts.length - 1]] = value
}

function walkDir(dir, exts) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "scripts"].includes(entry.name)) continue
      results.push(...walkDir(full, exts))
    } else if (exts.some(e => entry.name.endsWith(e))) {
      results.push(full)
    }
  }
  return results
}

// ── 1. Load messages ───────────────────────────────────────────────────

const messages = {}
for (const locale of LOCALES) {
  messages[locale] = loadJson(path.join(MSG_DIR, `${locale}.json`))
}
const enFlat = new Set(flattenKeys(messages["en"]))

let oldMessages = {}
try {
  for (const locale of LOCALES) {
    const p = path.join(OLD_PROJECT_PATH, `${locale}.json`)
    if (fs.existsSync(p)) oldMessages[locale] = loadJson(p)
  }
} catch { /* ignore */ }

// ── 2. Scan source files (variable-aware) ──────────────────────────────

const usedKeys = new Map() // fullKey -> [{ file, line }]

for (const filePath of walkDir(ROOT, [".ts", ".tsx"])) {
  const content = fs.readFileSync(filePath, "utf8")
  const lines = content.split("\n")
  const relPath = path.relative(ROOT, filePath)

  // Step A: Build a map of variable-name → namespace
  // Matches: const t = useTranslations("ns")
  //          const tc = useTranslations("ns")
  //          const tFoo = useTranslations("ns")
  //          const t = await getTranslations("ns")
  const varMap = new Map() // varName -> namespace
  const declRegex = /\b(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*["'`]([^"'`]+)["'`]\s*\)/g
  let dm
  while ((dm = declRegex.exec(content))) {
    varMap.set(dm[1], dm[2])
  }

  if (varMap.size === 0) continue

  // Step B: For each known variable, find all its t("key") calls
  for (const [varName, ns] of varMap) {
    // Match: varName("key"  or  varName.rich("key"  or  varName.raw("key"  etc.
    // Be careful with short var names like "t" — use word boundary
    const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const callRegex = new RegExp(
      `\\b${escaped}(?:\\.(?:rich|raw|has))?\\(\\s*["']([^"']+)["']`,
      "g"
    )

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx]
      let tm
      while ((tm = callRegex.exec(line))) {
        const key = tm[1]
        if (key.includes("${")) continue // skip dynamic
        const fullKey = `${ns}.${key}`
        if (!usedKeys.has(fullKey)) usedKeys.set(fullKey, [])
        usedKeys.get(fullKey).push({ file: relPath, line: lineIdx + 1 })
      }
    }
  }
}

// ── 3. Compare ─────────────────────────────────────────────────────────

const missing = []
const found = []

for (const [fullKey, locations] of usedKeys) {
  if (enFlat.has(fullKey)) found.push(fullKey)
  else missing.push({ key: fullKey, locations })
}
missing.sort((a, b) => a.key.localeCompare(b.key))

console.log(`\n📊 i18n Audit Report`)
console.log(`═══════════════════════════════════════════════════`)
console.log(`  Static keys found in code : ${usedKeys.size}`)
console.log(`  Keys present in en.json   : ${found.length}`)
console.log(`  Keys MISSING from en.json : ${missing.length}`)
console.log(`═══════════════════════════════════════════════════\n`)

if (missing.length === 0) {
  console.log("✅ No missing keys found!\n")
  process.exit(0)
}

// ── 4. Old-project key mapping ─────────────────────────────────────────

const NEW_TO_OLD_MAP = {
  "dashboard.configure.auth.basics": "dashboard.auth",
  "dashboard.configure.auth.steam": "dashboard.auth",
  "dashboard.configure.auth.tokens": "dashboard.tokens",
  "dashboard.configure.auth.tokens.create": "dashboard.tokens",
  "dashboard.configure.auth.tokens.revoke": "dashboard.tokens",
  "dashboard.configure.auth": "dashboard.auth",
  "dashboard.configure.safety": "dashboard.contentSafety",
  "dashboard.configure.notifications": "dashboard.notifications",
  "dashboard.monetize.mode": "dashboard.billing",
  "dashboard.monetize.currency": "dashboard.currency",
  "dashboard.monetize.iap": "dashboard.iapProducts",
  "dashboard.monetize.shared": "dashboard.billing",
  "dashboard.aiStudio": "dashboard.ai",
  "dashboard.aiStudio.apply": "dashboard.ai",
  "dashboard.aiStudio.chat": "dashboard.ai",
  "dashboard.aiStudio.code": "dashboard.ai",
  "dashboard.aiStudio.compare": "dashboard.ai",
  "dashboard.aiStudio.image": "dashboard.ai",
  "dashboard.aiStudio.mode": "dashboard.ai",
  "dashboard.aiStudio.params": "dashboard.ai",
  "dashboard.aiStudio.stream": "dashboard.ai",
  "dashboard.aiStudio.threeD": "dashboard.ai",
  "dashboard.aiStudio.voice": "dashboard.ai",
  "dashboard.shell": "dashboard.sidebar",
  "dashboard.shell.sidebar": "dashboard.sidebar",
  "dashboard.scope": "dashboard.header",
  "dashboard.wallet": "dashboard.wallet",
  "dashboard.sdk": "dashboard.sdk",
  "dashboard.support": "dashboard.support",
  "dashboard.logs": "dashboard.logs",
  "dashboard.settings": "dashboard.settings",
  "dashboard.onboarding": "dashboard.profile",
  "dashboard.overview": "dashboard.overview",
}

function tryFindInOld(fullKey) {
  if (!oldMessages["en"]) return null
  // Try mapped prefix → old prefix, same suffix
  for (const [newPfx, oldPfx] of Object.entries(NEW_TO_OLD_MAP)) {
    if (fullKey.startsWith(newPfx + ".")) {
      const suffix = fullKey.slice(newPfx.length + 1)
      const oldKey = `${oldPfx}.${suffix}`
      const val = getNestedValue(oldMessages["en"], oldKey)
      if (val !== undefined && typeof val === "string") return { oldKey, en: val }
    }
  }
  // Try direct match
  const v = getNestedValue(oldMessages["en"], fullKey)
  if (v !== undefined && typeof v === "string") return { oldKey: fullKey, en: v }
  return null
}

// ── 5. Report ──────────────────────────────────────────────────────────

const fixable = []
const unfixable = []

for (const { key, locations } of missing) {
  const old = tryFindInOld(key)
  const loc = locations.map(l => `    ${l.file}:${l.line}`).join("\n")
  if (old) {
    console.log(`  🔧 ${key}`)
    console.log(`     ← old: ${old.oldKey} = "${old.en}"`)
    console.log(loc)
    fixable.push({ key, oldKey: old.oldKey })
  } else {
    console.log(`  ⚠  ${key}`)
    console.log(loc)
    unfixable.push({ key, locations })
  }
  console.log()
}

console.log(`📋 Summary:`)
console.log(`  🔧 Can auto-fill from old project: ${fixable.length}`)
console.log(`  ⚠  Need manual translation:        ${unfixable.length}`)

// ── 6. --fix mode ──────────────────────────────────────────────────────

if (FIX_MODE && (fixable.length > 0 || unfixable.length > 0)) {
  console.log(`\n🔧 Applying fixes...\n`)

  for (const locale of LOCALES) {
    const msgFile = path.join(MSG_DIR, `${locale}.json`)
    const data = loadJson(msgFile)
    let count = 0

    for (const { key, oldKey } of fixable) {
      // Try locale-specific old value first
      const localeVal = oldMessages[locale] ? getNestedValue(oldMessages[locale], oldKey) : undefined
      if (localeVal !== undefined && typeof localeVal === "string") {
        setNestedValue(data, key, localeVal)
        count++
      } else {
        // Fallback to en
        const enVal = oldMessages["en"] ? getNestedValue(oldMessages["en"], oldKey) : undefined
        if (enVal !== undefined && typeof enVal === "string") {
          setNestedValue(data, key, locale === "en" ? enVal : `[TODO:${locale}] ${enVal}`)
          count++
        }
      }
    }

    for (const { key } of unfixable) {
      if (getNestedValue(data, key) !== undefined) continue
      const leafName = key.split(".").pop()
      setNestedValue(data, key, `[TODO] ${leafName}`)
      count++
    }

    if (count > 0) {
      fs.writeFileSync(msgFile, JSON.stringify(data, null, 2) + "\n", "utf8")
      console.log(`  ✅ ${locale}.json — ${count} keys added`)
    }
  }
  console.log(`\nDone! Search for "[TODO" in message files to find keys needing manual translation.`)
}

if (!FIX_MODE && missing.length > 0) {
  console.log(`\n💡 Run with --fix to auto-fill from old project and add TODO placeholders.`)
}
