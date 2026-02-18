import type { ModerationProvider } from '../types'
import { VVEAIProvider } from './vveai'

const providers: Record<string, () => ModerationProvider> = {
  vveai: () => new VVEAIProvider(),
}

export function getProvider(name: string = 'vveai'): ModerationProvider {
  const providerFactory = providers[name]
  if (!providerFactory) {
    throw new Error(`Unknown moderation provider: ${name}. Available providers: ${Object.keys(providers).join(', ')}`)
  }
  return providerFactory()
}

export { VVEAIProvider }
