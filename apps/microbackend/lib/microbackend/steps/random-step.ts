/**
 * Random Step
 *
 * Core game primitive: dice rolls, loot drops, card shuffles, UUID generation.
 */

import { randomUUID } from "crypto"

// ---- Types ----

interface RandomStepConfig {
  mode: 'integer' | 'number' | 'pick' | 'shuffle' | 'uuid'
  min?: number
  max?: number
  items?: unknown[]
  count?: number
}

// ---- Execution ----

export function executeRandom(config: RandomStepConfig): Record<string, unknown> {
  const { mode } = config

  switch (mode) {
    case 'integer': {
      const min = Math.ceil(config.min ?? 0)
      const max = Math.floor(config.max ?? 100)
      const value = Math.floor(Math.random() * (max - min + 1)) + min
      return { value }
    }

    case 'number': {
      const min = config.min ?? 0
      const max = config.max ?? 1
      const value = Math.random() * (max - min) + min
      return { value }
    }

    case 'pick': {
      const items = Array.isArray(config.items) ? config.items : []
      if (items.length === 0) return { value: null, items: [] }
      const count = Math.min(Math.max(config.count ?? 1, 1), items.length)
      // Fisher-Yates partial shuffle for picking N items
      const copy = [...items]
      const picked: unknown[] = []
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * (copy.length - i)) + i
        ;[copy[i], copy[idx]] = [copy[idx], copy[i]]
        picked.push(copy[i])
      }
      return {
        value: count === 1 ? picked[0] : picked,
        items: picked,
      }
    }

    case 'shuffle': {
      const items = Array.isArray(config.items) ? [...config.items] : []
      // Fisher-Yates shuffle
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[items[i], items[j]] = [items[j], items[i]]
      }
      return { items, value: items }
    }

    case 'uuid': {
      const value = randomUUID()
      return { value }
    }

    default:
      throw new Error(`Random: unknown mode "${mode}"`)
  }
}
