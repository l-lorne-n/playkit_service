/**
 * Preset aspect ratios with their default sizes
 * Format: ratio -> default size
 * These are the available presets that admins can select from
 */
export const ASPECT_RATIO_PRESETS: Record<string, string> = {
  '1:1': '1024x1024',
  '2:3': '832x1248',
  '3:2': '1248x832',
  '3:4': '896x1152',
  '4:3': '1152x896',
  '4:5': '896x1120',
  '5:4': '1120x896',
  '9:16': '768x1344',
  '16:9': '1344x768',
  '21:9': '1344x576',
}

/**
 * Default size to aspectRatio mapping (for backwards compatibility)
 * This is the format stored in the database: size -> ratio
 */
export const DEFAULT_ASPECT_RATIO_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(ASPECT_RATIO_PRESETS).map(([ratio, size]) => [size, ratio])
)

/**
 * Convert ratio->size presets to size->ratio format for storage
 */
export function presetsToSizeMap(selectedRatios: string[]): Record<string, string> {
  const result: Record<string, string> = {}
  for (const ratio of selectedRatios) {
    const size = ASPECT_RATIO_PRESETS[ratio]
    if (size) {
      result[size] = ratio
    }
  }
  return result
}

/**
 * Convert size->ratio map to list of selected ratios
 */
export function sizeMapToPresets(sizeMap: Record<string, string>): string[] {
  const presetRatios = new Set(Object.keys(ASPECT_RATIO_PRESETS))
  return Object.values(sizeMap).filter(ratio => presetRatios.has(ratio))
}

/**
 * Get custom entries (not matching presets) from a size->ratio map
 */
export function getCustomEntries(sizeMap: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [size, ratio] of Object.entries(sizeMap)) {
    // Check if this is NOT a preset (either the ratio isn't in presets, or the size doesn't match)
    if (!ASPECT_RATIO_PRESETS[ratio] || ASPECT_RATIO_PRESETS[ratio] !== size) {
      result[size] = ratio
    }
  }
  return result
}
