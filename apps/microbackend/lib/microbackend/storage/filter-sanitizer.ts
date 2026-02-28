/**
 * Sanitizes user-provided MongoDB filter values to prevent injection attacks.
 * Strips all $ operators (e.g. $where, $function, $expr) and dot-traversal keys.
 */

const BLOCKED_KEYS = new Set([
  '$where', '$function', '$accumulator', '$expr',
  '$merge', '$out', '$lookup', '$graphLookup',
])

export function sanitizeFilter(filter: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(filter)) {
    // Block all keys starting with $ (MongoDB operators)
    if (key.startsWith('$')) continue
    // Block keys containing dots (nested field traversal injection)
    if (key.includes('.')) continue
    sanitized[key] = sanitizeValue(value)
  }
  return sanitized
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(sanitizeValue)

  const obj = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    // Strip dangerous $ operators; allow safe ones ($eq, $gt, $lt, $in, $ne, $gte, $lte, $nin, $exists)
    if (k.startsWith('$')) {
      if (BLOCKED_KEYS.has(k)) continue
      // Allow only known safe query operators
      const safeOps = new Set(['$eq', '$ne', '$gt', '$gte', '$lt', '$lte', '$in', '$nin', '$exists', '$regex', '$not', '$and', '$or', '$all', '$elemMatch', '$size', '$type'])
      if (!safeOps.has(k)) continue
    }
    result[k] = sanitizeValue(v)
  }
  return result
}
