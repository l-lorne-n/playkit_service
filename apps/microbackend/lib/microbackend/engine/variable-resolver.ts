import type { VariablePool, ValueSelector } from "../types"

/**
 * Resolves a ValueSelector against the variable pool.
 */
export function resolveSelector(
  pool: VariablePool,
  selector: ValueSelector
): unknown {
  if (!selector || selector.length < 2) return undefined

  const [nodeId, ...fieldPath] = selector
  let current: unknown = pool[nodeId]

  for (const key of fieldPath) {
    if (current === null || current === undefined) return undefined

    if (typeof current === 'object' && !Array.isArray(current)) {
      current = (current as Record<string, unknown>)[key]
    } else if (Array.isArray(current)) {
      const index = parseInt(key, 10)
      if (isNaN(index)) return undefined
      current = current[index]
    } else {
      return undefined
    }
  }

  return current
}

/**
 * Resolves template strings with embedded variable references.
 * Format: {{#nodeId.field.nested#}}
 */
export function resolveTemplate(
  pool: VariablePool,
  template: string
): unknown {
  if (typeof template !== 'string') return template

  const PATTERN = /\{\{#([^#]+)#\}\}/g

  // Check if the entire string is a single reference
  const singleMatch = template.match(/^\{\{#([^#]+)#\}\}$/)
  if (singleMatch) {
    const path = singleMatch[1].split('.')
    const selector: ValueSelector = path as ValueSelector
    return resolveSelector(pool, selector)
  }

  // Mixed string: replace all references with string values
  return template.replace(PATTERN, (_match, expression: string) => {
    const path = expression.split('.')
    const selector: ValueSelector = path as ValueSelector
    const value = resolveSelector(pool, selector)

    if (value === null || value === undefined) return ''
    if (typeof value === 'object') return JSON.stringify(value)
    return String(value)
  })
}

/**
 * Resolves a config value that may be a ValueSelector, template string, or literal.
 */
export function resolveConfigValue(
  pool: VariablePool,
  value: unknown
): unknown {
  // ValueSelector: array of strings like ['nodeId', 'field']
  if (Array.isArray(value) && value.length >= 2 && value.every(v => typeof v === 'string')) {
    return resolveSelector(pool, value as ValueSelector)
  }

  // Template string
  if (typeof value === 'string' && value.includes('{{#')) {
    return resolveTemplate(pool, value)
  }

  // Literal value
  return value
}
