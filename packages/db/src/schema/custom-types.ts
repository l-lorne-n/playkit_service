// ============================================
// Numeric Formatting Utilities
// ============================================

/**
 * Format a number to a fixed decimal precision string for database storage.
 * Prevents "numeric field overflow" errors from JavaScript floating-point imprecision.
 * 
 * @param value - The number to format
 * @param decimalPlaces - Number of decimal places to preserve
 * @returns A string with exactly the specified decimal places
 * 
 * @example
 * toNumericString(0.1 + 0.2, 4)  // Returns "0.3000" instead of "0.30000000000000004"
 * toNumericString(99.999, 2)     // Returns "100.00"
 * toNumericString(null, 2)       // Returns "0.00"
 */
export function toNumericString(value: number | string | null | undefined, decimalPlaces: number): string {
  if (value === null || value === undefined) {
    return (0).toFixed(decimalPlaces)
  }
  // Drizzle returns numeric columns as strings — handle both types
  const num = typeof value === 'string' ? parseFloat(value) : value
  if (typeof num !== 'number' || isNaN(num)) {
    return (0).toFixed(decimalPlaces)
  }
  return num.toFixed(decimalPlaces)
}

/**
 * Precision constants for common database column types.
 * Use these with toNumericString() for consistent formatting.
 */
export const NUMERIC_PRECISION = {
  /** For NUMERIC(10,2) - prices, display amounts */
  PRICE: 2,
  /** For NUMERIC(5,4) - rates like recharge_rate, discount_rate_snapshot */
  RATE_5_4: 4,
  /** For NUMERIC(3,2) - rates like discount_rate */
  RATE_3_2: 2,
  /** For NUMERIC(16,8) or NUMERIC(10,8) - high precision currency/costs */
  CURRENCY: 8,
  /** For NUMERIC(10,4) - medium precision costs */
  COST: 4,
} as const

