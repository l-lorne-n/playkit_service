import fs from "fs"
import path from "path"

// ── Part 1: useTranslations replacements ──

const mapping = {
  'studio.ai.apply': 'dashboard.aiStudio.apply',
  'studio.ai.chat': 'dashboard.aiStudio.chat',
  'studio.ai.code': 'dashboard.aiStudio.code',
  'studio.ai.compare': 'dashboard.aiStudio.compare',
  'studio.ai.image': 'dashboard.aiStudio.image',
  'studio.ai.params': 'dashboard.aiStudio.params',
  'studio.ai.mode': 'dashboard.aiStudio.mode',
  'studio.ai.stream': 'dashboard.aiStudio.stream',
  'studio.ai.threeD': 'dashboard.aiStudio.threeD',
  'studio.ai.voice': 'dashboard.aiStudio.voice',
  'studio.ai': 'dashboard.aiStudio',
  'studio.configure.auth.basics': 'dashboard.configure.auth.basics',
  'studio.configure.auth.tokens.create': 'dashboard.configure.auth.tokens.create',
  'studio.configure.auth.tokens.revoke': 'dashboard.configure.auth.tokens.revoke',
  'studio.configure.auth.steam': 'dashboard.configure.auth.steam',
  'studio.configure.auth.tokens': 'dashboard.configure.auth.tokens',
  'studio.configure.notifications': 'dashboard.configure.notifications',
  'studio.configure.safety': 'dashboard.configure.safety',
  'studio.monetize.shared': 'dashboard.monetize.shared',
  'studio.monetize.currency': 'dashboard.monetize.currency',
  'studio.monetize.iap.fields': 'dashboard.monetize.iap.fields',
  'studio.monetize.iap': 'dashboard.monetize.iap',
  'studio.monetize.mode': 'dashboard.monetize.mode',
  'studio.observe.activity': 'dashboard.observe.activity',
  'studio.observe.spend': 'dashboard.observe.spend',
  'studio.onboarding.application': 'dashboard.onboarding.application',
  'studio.onboarding.options': 'dashboard.onboarding.options',
  'studio.onboarding.pending': 'dashboard.onboarding.pending',
  'studio.onboarding.rejected': 'dashboard.onboarding.rejected',
  'studio.onboarding.welcomeIntro': 'dashboard.onboarding.welcomeIntro',
  'studio.onboarding': 'dashboard.onboarding',
  'studio.playerWelcome': 'dashboard.playerWelcome',
  'studio.logs': 'dashboard.logs',
  'studio.palette': 'dashboard.shell.palette',
  'studio.placeholder': 'dashboard.placeholder',
  'studio.scope': 'dashboard.scope',
  'studio.sdk': 'dashboard.sdk',
  'studio.settings': 'dashboard.settings',
  'studio.sidebar': 'dashboard.shell.sidebar',
  'studio.support': 'dashboard.support',
  'studio.wallet': 'dashboard.wallet',
  'studio': 'dashboard.shell',
}

// Sort by key length descending so longer matches are tried first
const sortedKeys = Object.keys(mapping).sort((a, b) => b.length - a.length)

function walkDir(dir) {
  const files = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.next') {
      files.push(...walkDir(full))
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name)) {
      files.push(full)
    }
  }
  return files
}

const dashboardDir = path.resolve('apps/dashboard')
const tsFiles = walkDir(dashboardDir)

let totalReplacements = 0

for (const file of tsFiles) {
  let content = fs.readFileSync(file, 'utf8')
  let changed = false

  for (const key of sortedKeys) {
    const target = mapping[key]
    // Match useTranslations("studio...") with both quote styles
    const pattern = new RegExp(`useTranslations\\(["']${key.replace(/\./g, '\\.')}["']\\)`, 'g')
    const newContent = content.replace(pattern, `useTranslations("${target}")`)
    if (newContent !== content) {
      const count = (content.match(pattern) || []).length
      totalReplacements += count
      console.log(`  ${path.relative(dashboardDir, file)}: "${key}" → "${target}" (${count}x)`)
      content = newContent
      changed = true
    }
  }

  if (changed) {
    fs.writeFileSync(file, content)
  }
}

console.log(`\nPart 1 done: ${totalReplacements} useTranslations replacements\n`)

// ── Part 2: JSON message file transformations ──

const jsonFiles = [
  'apps/dashboard/messages/en.json',
  'apps/dashboard/messages/zh-CN.json',
  'apps/dashboard/messages/zh-TW.json',
]

// Keys to keep in dashboard (actively used)
const keepDashboardKeys = new Set([
  'overview', 'marketplace', 'eduUpgrade', 'workflows', 'unsupportedBrowser',
  'iconSelector', 'profile', 'speedIndicator', 'giftCode', 'createChannel',
  'createGame', 'editGame', 'preferences', 'gifts', 'notifications', 'welcome',
])

// Keys to delete from dashboard (dead/replaced)
const deadDashboardKeys = new Set([
  'sidebar', 'groups', 'header', 'titles', 'emptyState', 'chooseTitlePrompt',
  'aiOverview', 'tokens', 'data', 'auth', 'contentSafety', 'billing',
  'currency', 'bonus', 'iapProducts', 'defaultModels', 'ai',
  // These will be REPLACED by studio.X versions:
  'wallet', 'sdk', 'settings', 'logs',
])

for (const jsonFile of jsonFiles) {
  const fullPath = path.resolve(jsonFile)
  const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'))

  const studio = data.studio
  if (!studio) {
    console.log(`WARNING: No "studio" key found in ${jsonFile}`)
    continue
  }

  const dashboard = data.dashboard || {}

  // 1. Create dashboard.shell with sidebar and palette from studio
  dashboard.shell = {}
  if (studio.sidebar) dashboard.shell.sidebar = studio.sidebar
  if (studio.palette) dashboard.shell.palette = studio.palette

  // 2. Move studio keys to dashboard (REPLACE, not merge)
  if (studio.scope) dashboard.scope = studio.scope
  if (studio.placeholder) dashboard.placeholder = studio.placeholder
  if (studio.ai) dashboard.aiStudio = studio.ai
  if (studio.onboarding) dashboard.onboarding = studio.onboarding
  if (studio.playerWelcome) dashboard.playerWelcome = studio.playerWelcome
  if (studio.monetize) dashboard.monetize = studio.monetize
  if (studio.wallet) dashboard.wallet = studio.wallet
  if (studio.configure) dashboard.configure = studio.configure
  if (studio.sdk) dashboard.sdk = studio.sdk
  if (studio.support) dashboard.support = studio.support
  if (studio.logs) dashboard.logs = studio.logs
  if (studio.settings) dashboard.settings = studio.settings
  if (studio.observe) dashboard.observe = studio.observe

  // 3. Remove dead dashboard keys
  for (const key of deadDashboardKeys) {
    delete dashboard[key]
  }

  // 4. Update data
  data.dashboard = dashboard
  delete data.studio

  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2) + '\n')

  // Verify
  const verify = JSON.parse(fs.readFileSync(fullPath, 'utf8'))
  const checks = {
    'no studio key': !verify.studio,
    'dashboard.shell exists': !!verify.dashboard?.shell,
    'dashboard.shell.sidebar exists': !!verify.dashboard?.shell?.sidebar,
    'dashboard.shell.palette exists': !!verify.dashboard?.shell?.palette,
    'dashboard.aiStudio exists': !!verify.dashboard?.aiStudio,
    'dashboard.scope exists': !!verify.dashboard?.scope,
    'dashboard.configure exists': !!verify.dashboard?.configure,
    'dashboard.monetize exists': !!verify.dashboard?.monetize,
    'dashboard.observe exists': !!verify.dashboard?.observe,
  }

  console.log(`\n${jsonFile}:`)
  for (const [name, ok] of Object.entries(checks)) {
    console.log(`  ${ok ? '✓' : '✗'} ${name}`)
  }
  console.log(`  Dashboard keys: ${Object.keys(verify.dashboard).join(', ')}`)
}

console.log('\nDone!')
