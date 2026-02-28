/**
 * Array Step
 *
 * Safe array operations for processing query results, inventory items,
 * leaderboards, and player stats. No arbitrary expressions — only
 * predefined safe operations.
 */

// ---- Types ----

interface ArrayStepConfig {
  operation: 'length' | 'first' | 'last' | 'at' | 'slice'
    | 'reverse' | 'sort' | 'filter_equals' | 'pluck' | 'sum' | 'unique'
  items: unknown[]
  /** Index for 'at' operation */
  index?: number
  /** Start/end for 'slice' */
  start?: number
  end?: number
  /** Sort direction */
  direction?: 'asc' | 'desc'
  /** Field name for sort, filter_equals, pluck, sum */
  field?: string
  /** Value to compare against for filter_equals */
  matchValue?: unknown
}

// ---- Helpers ----

function getField(item: unknown, field: string): unknown {
  if (item === null || item === undefined || typeof item !== 'object') return undefined
  return (item as Record<string, unknown>)[field]
}

// ---- Execution ----

export function executeArray(config: ArrayStepConfig): Record<string, unknown> {
  const items = Array.isArray(config.items) ? config.items : []

  switch (config.operation) {
    case 'length':
      return { value: items.length, length: items.length }

    case 'first':
      return { value: items[0] ?? null, length: items.length }

    case 'last':
      return { value: items.length > 0 ? items[items.length - 1] : null, length: items.length }

    case 'at': {
      const idx = config.index ?? 0
      const resolved = idx < 0 ? items.length + idx : idx
      return { value: items[resolved] ?? null, length: items.length }
    }

    case 'slice': {
      const sliced = items.slice(config.start ?? 0, config.end)
      return { items: sliced, value: sliced, length: sliced.length }
    }

    case 'reverse': {
      const reversed = [...items].reverse()
      return { items: reversed, value: reversed, length: reversed.length }
    }

    case 'sort': {
      const field = config.field
      const desc = config.direction === 'desc'
      const sorted = [...items].sort((a, b) => {
        const va = field ? getField(a, field) : a
        const vb = field ? getField(b, field) : b
        // Numeric comparison if both are numbers
        if (typeof va === 'number' && typeof vb === 'number') {
          return desc ? vb - va : va - vb
        }
        // String comparison otherwise
        const sa = String(va ?? '')
        const sb = String(vb ?? '')
        return desc ? sb.localeCompare(sa) : sa.localeCompare(sb)
      })
      return { items: sorted, value: sorted, length: sorted.length }
    }

    case 'filter_equals': {
      const field = config.field
      if (!field) return { items, value: items, length: items.length }
      const filtered = items.filter(item => getField(item, field) === config.matchValue)
      return { items: filtered, value: filtered, length: filtered.length }
    }

    case 'pluck': {
      const field = config.field
      if (!field) return { items: [], value: [], length: 0 }
      const plucked = items.map(item => getField(item, field))
      return { items: plucked, value: plucked, length: plucked.length }
    }

    case 'sum': {
      const field = config.field
      let total = 0
      for (const item of items) {
        const v = field ? getField(item, field) : item
        if (typeof v === 'number' && Number.isFinite(v)) total += v
      }
      return { value: total, length: items.length }
    }

    case 'unique': {
      const field = config.field
      if (field) {
        const seen = new Set()
        const result = items.filter(item => {
          const v = getField(item, field)
          if (seen.has(v)) return false
          seen.add(v)
          return true
        })
        return { items: result, value: result, length: result.length }
      }
      const unique = [...new Set(items.map(i => JSON.stringify(i)))].map(s => JSON.parse(s))
      return { items: unique, value: unique, length: unique.length }
    }

    default:
      throw new Error(`Array: unknown operation "${config.operation}"`)
  }
}
