/**
 * Math Step
 *
 * Game calculations: damage formulas, XP curves, price discounts, stat modifiers.
 * NaN/Infinity results are converted to 0 as a safe fallback.
 */

// ---- Types ----

interface MathStepConfig {
  operation: 'add' | 'subtract' | 'multiply' | 'divide' | 'modulo'
    | 'min' | 'max' | 'clamp' | 'round' | 'floor' | 'ceil'
    | 'abs' | 'power'
  a: number
  b?: number
  /** Used only for 'clamp': clamp(a, min, max) */
  min?: number
  max?: number
}

// ---- Helpers ----

function safeNum(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return n
}

// ---- Execution ----

export function executeMath(config: MathStepConfig): Record<string, unknown> {
  const a = safeNum(config.a)
  const b = safeNum(config.b)

  let result: number

  switch (config.operation) {
    case 'add':
      result = a + b
      break
    case 'subtract':
      result = a - b
      break
    case 'multiply':
      result = a * b
      break
    case 'divide':
      result = b === 0 ? 0 : a / b
      break
    case 'modulo':
      result = b === 0 ? 0 : a % b
      break
    case 'min':
      result = Math.min(a, b)
      break
    case 'max':
      result = Math.max(a, b)
      break
    case 'clamp': {
      const lo = safeNum(config.min ?? 0)
      const hi = safeNum(config.max ?? 1)
      result = Math.min(Math.max(a, lo), hi)
      break
    }
    case 'round':
      result = Math.round(a)
      break
    case 'floor':
      result = Math.floor(a)
      break
    case 'ceil':
      result = Math.ceil(a)
      break
    case 'abs':
      result = Math.abs(a)
      break
    case 'power':
      result = Math.pow(a, b)
      break
    default:
      throw new Error(`Math: unknown operation "${config.operation}"`)
  }

  // NaN/Infinity safety
  if (!Number.isFinite(result)) result = 0

  return { value: result }
}
