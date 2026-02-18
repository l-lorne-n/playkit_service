import { ERROR_CODES } from "@playkit/common/errors"

export interface SizeValidationConfig {
  mode: 'free' | 'multiplier' | 'enum' | 'aspectRatio'
  maxWidth?: number
  maxHeight?: number
  multiplier?: number
  enumValues?: string[]
  aspectRatioMap?: Record<string, string>  // {"1024x1024": "1:1", "1792x1024": "16:9"}
}

export interface SizeValidationResult {
  valid: boolean
  error?: {
    code: string
    message: string
  }
  /** The converted aspectRatio when mode is 'aspectRatio' */
  convertedAspectRatio?: string
}

/**
 * 验证图像尺寸参数
 * @param size 尺寸字符串，格式如 "1024x768" 或 "512x512"
 * @param config 验证配置
 * @returns 验证结果
 */
export function validateImageSize(size: string | undefined, config: SizeValidationConfig): SizeValidationResult {
  // 如果没有提供size，认为是有效的（使用模型默认值）
  if (!size) {
    return { valid: true }
  }

  // 确保size是字符串类型
  const sizeStr = typeof size === 'string' ? size : String(size)

  // 解析尺寸字符串
  const sizeMatch = sizeStr.match(/^(\d+)x(\d+)$/i)
  if (!sizeMatch) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.INVALID_SIZE_FORMAT || 'INVALID_SIZE_FORMAT',
        message: `无效的尺寸格式: "${sizeStr}"。请使用格式如 "1024x768" 的尺寸参数。`
      }
    }
  }

  const width = parseInt(sizeMatch[1], 10)
  const height = parseInt(sizeMatch[2], 10)

  // 基本验证：尺寸必须为正数
  if (width <= 0 || height <= 0) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.INVALID_SIZE_VALUE || 'INVALID_SIZE_VALUE',
        message: `尺寸必须为正数。提供的尺寸: ${width}x${height}`
      }
    }
  }

  // 根据模式进行验证
  switch (config.mode) {
    case 'free':
      return validateFreeMode(width, height, config)

    case 'multiplier':
      return validateMultiplierMode(width, height, config)

    case 'enum':
      return validateEnumMode(sizeStr, config)

    case 'aspectRatio':
      return validateAspectRatioMode(sizeStr, config)

    default:
      // 如果没有配置验证模式，默认通过
      return { valid: true }
  }
}

/**
 * 自由模式验证：只检查最大宽度和高度
 */
function validateFreeMode(width: number, height: number, config: SizeValidationConfig): SizeValidationResult {
  const maxWidth = config.maxWidth || 4096
  const maxHeight = config.maxHeight || 4096

  if (width > maxWidth) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_EXCEEDS_LIMIT || 'SIZE_EXCEEDS_LIMIT',
        message: `宽度超过最大限制。最大宽度: ${maxWidth}px，提供的宽度: ${width}px`
      }
    }
  }

  if (height > maxHeight) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_EXCEEDS_LIMIT || 'SIZE_EXCEEDS_LIMIT',
        message: `高度超过最大限制。最大高度: ${maxHeight}px，提供的高度: ${height}px`
      }
    }
  }

  return { valid: true }
}

/**
 * 倍数模式验证：尺寸必须是指定倍数，同时检查最大限制
 */
function validateMultiplierMode(width: number, height: number, config: SizeValidationConfig): SizeValidationResult {
  const multiplier = config.multiplier || 64
  const maxWidth = config.maxWidth || 4096
  const maxHeight = config.maxHeight || 4096

  // 检查是否为倍数
  if (width % multiplier !== 0 || height % multiplier !== 0) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_NOT_MULTIPLE || 'SIZE_NOT_MULTIPLE',
        message: `尺寸必须是 ${multiplier} 的倍数。提供的尺寸: ${width}x${height}`
      }
    }
  }

  // 检查最大限制
  if (width > maxWidth) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_EXCEEDS_LIMIT || 'SIZE_EXCEEDS_LIMIT',
        message: `宽度超过最大限制。最大宽度: ${maxWidth}px，提供的宽度: ${width}px`
      }
    }
  }

  if (height > maxHeight) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_EXCEEDS_LIMIT || 'SIZE_EXCEEDS_LIMIT',
        message: `高度超过最大限制。最大高度: ${maxHeight}px，提供的高度: ${height}px`
      }
    }
  }

  return { valid: true }
}

/**
 * 枚举模式验证：尺寸必须在允许的枚举列表中
 */
function validateEnumMode(size: string, config: SizeValidationConfig): SizeValidationResult {
  const enumValues = config.enumValues || []

  if (enumValues.length === 0) {
    // 如果没有配置枚举值，默认通过
    return { valid: true }
  }

  // 标准化尺寸字符串（转换为小写进行比较）
  const normalizedSize = size.toLowerCase()
  const normalizedEnumValues = enumValues.map(v => v.toLowerCase())

  if (!normalizedEnumValues.includes(normalizedSize)) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_NOT_ALLOWED || 'SIZE_NOT_ALLOWED',
        message: `尺寸 "${size}" 不在允许的尺寸列表中。允许的尺寸: ${enumValues.join(', ')}`
      }
    }
  }

  return { valid: true }
}

/**
 * 宽高比模式验证：尺寸必须在映射表中，返回转换后的aspectRatio
 */
function validateAspectRatioMode(size: string, config: SizeValidationConfig): SizeValidationResult {
  const aspectRatioMap = config.aspectRatioMap || {}

  if (Object.keys(aspectRatioMap).length === 0) {
    // 如果没有配置映射表，默认通过
    return { valid: true }
  }

  // 标准化尺寸字符串进行比较
  const normalizedSize = size.toLowerCase()
  const normalizedMap: Record<string, string> = {}
  for (const [key, value] of Object.entries(aspectRatioMap)) {
    normalizedMap[key.toLowerCase()] = value
  }

  const aspectRatio = normalizedMap[normalizedSize]
  if (!aspectRatio) {
    return {
      valid: false,
      error: {
        code: ERROR_CODES.SIZE_NOT_ALLOWED || 'SIZE_NOT_ALLOWED',
        message: `尺寸 "${size}" 不在允许的尺寸列表中。允许的尺寸: ${Object.keys(aspectRatioMap).join(', ')}`
      }
    }
  }

  return {
    valid: true,
    convertedAspectRatio: aspectRatio
  }
}

// ============================================================================
// Size Fix (auto-correction)
// ============================================================================

const UNIVERSAL_FALLBACK_SIZE = '1024x1024'

export interface SizeFixResult {
  /** The corrected size string */
  fixedSize: string
  /** The original invalid size */
  originalSize: string
  /** Converted aspectRatio (for aspectRatio mode) */
  convertedAspectRatio?: string
  /** Human-readable description of the fix */
  fixDescription: string
}

/**
 * Auto-fix an invalid image size to the closest valid value
 */
export function fixImageSize(size: string, config: SizeValidationConfig): SizeFixResult {
  const sizeStr = typeof size === 'string' ? size : String(size)
  const sizeMatch = sizeStr.match(/^(\d+)x(\d+)$/i)

  if (!sizeMatch) {
    return {
      fixedSize: UNIVERSAL_FALLBACK_SIZE,
      originalSize: sizeStr,
      fixDescription: `Cannot parse "${sizeStr}", using fallback ${UNIVERSAL_FALLBACK_SIZE}`,
    }
  }

  const width = parseInt(sizeMatch[1], 10)
  const height = parseInt(sizeMatch[2], 10)

  let result: { size: string; aspectRatio?: string }

  switch (config.mode) {
    case 'enum':
      result = fixEnumMode(width, height, config)
      break
    case 'multiplier':
      result = fixMultiplierMode(width, height, config)
      break
    case 'free':
      result = fixFreeMode(width, height, config)
      break
    case 'aspectRatio':
      result = fixAspectRatioMode(width, height, config)
      break
    default:
      return {
        fixedSize: UNIVERSAL_FALLBACK_SIZE,
        originalSize: sizeStr,
        fixDescription: `Unknown mode "${config.mode}", using fallback ${UNIVERSAL_FALLBACK_SIZE}`,
      }
  }

  return {
    fixedSize: result.size,
    originalSize: sizeStr,
    convertedAspectRatio: result.aspectRatio,
    fixDescription: `${sizeStr} -> ${result.size} (mode: ${config.mode})`,
  }
}

function parseSizeEntries(values: string[]): Array<{ size: string; w: number; h: number }> {
  const entries: Array<{ size: string; w: number; h: number }> = []
  for (const v of values) {
    const m = v.match(/^(\d+)x(\d+)$/i)
    if (m) entries.push({ size: v, w: parseInt(m[1], 10), h: parseInt(m[2], 10) })
  }
  return entries
}

function findClosestSize(
  width: number,
  height: number,
  entries: Array<{ size: string; w: number; h: number }>
): string {
  if (entries.length === 0) return UNIVERSAL_FALLBACK_SIZE

  const requestedRatio = width / height
  const requestedPixels = width * height

  let bestMatch = entries[0].size
  let bestRatioDiff = Infinity
  let bestPixelDiff = Infinity

  for (const { size, w, h } of entries) {
    const ratioDiff = Math.abs(w / h - requestedRatio)
    const pixelDiff = Math.abs(w * h - requestedPixels)

    if (
      ratioDiff < bestRatioDiff - 0.01 ||
      (Math.abs(ratioDiff - bestRatioDiff) <= 0.01 && pixelDiff < bestPixelDiff)
    ) {
      bestMatch = size
      bestRatioDiff = ratioDiff
      bestPixelDiff = pixelDiff
    }
  }

  return bestMatch
}

function fixEnumMode(width: number, height: number, config: SizeValidationConfig): { size: string } {
  const entries = parseSizeEntries(config.enumValues || [])
  return { size: findClosestSize(width, height, entries) }
}

function fixMultiplierMode(width: number, height: number, config: SizeValidationConfig): { size: string } {
  const multiplier = config.multiplier || 64
  const maxWidth = config.maxWidth || 4096
  const maxHeight = config.maxHeight || 4096

  let fixedW = Math.round(width / multiplier) * multiplier
  let fixedH = Math.round(height / multiplier) * multiplier

  fixedW = Math.max(fixedW, multiplier)
  fixedH = Math.max(fixedH, multiplier)

  if (fixedW > maxWidth) fixedW = Math.floor(maxWidth / multiplier) * multiplier
  if (fixedH > maxHeight) fixedH = Math.floor(maxHeight / multiplier) * multiplier

  return { size: `${fixedW}x${fixedH}` }
}

function fixFreeMode(width: number, height: number, config: SizeValidationConfig): { size: string } {
  const maxWidth = config.maxWidth || 4096
  const maxHeight = config.maxHeight || 4096

  const fixedW = Math.max(1, Math.min(width, maxWidth))
  const fixedH = Math.max(1, Math.min(height, maxHeight))

  return { size: `${fixedW}x${fixedH}` }
}

function fixAspectRatioMode(width: number, height: number, config: SizeValidationConfig): { size: string; aspectRatio: string } {
  const aspectRatioMap = config.aspectRatioMap || {}
  const mapEntries = Object.entries(aspectRatioMap)

  if (mapEntries.length === 0) {
    return { size: UNIVERSAL_FALLBACK_SIZE, aspectRatio: '1:1' }
  }

  const sizeKeys = mapEntries.map(([k]) => k)
  const entries = parseSizeEntries(sizeKeys)
  const bestSize = findClosestSize(width, height, entries)

  // Look up the aspect ratio for the matched size (case-insensitive)
  const normalizedBest = bestSize.toLowerCase()
  for (const [k, v] of mapEntries) {
    if (k.toLowerCase() === normalizedBest) {
      return { size: bestSize, aspectRatio: v }
    }
  }

  return { size: bestSize, aspectRatio: mapEntries[0][1] }
}

// ============================================================================
// Config Extraction
// ============================================================================

/**
 * 从平台模型模板获取尺寸验证配置
 */
export function getSizeValidationConfig(template: any): SizeValidationConfig {
  const config: SizeValidationConfig = {
    mode: template.size_validation_mode || 'free',
    maxWidth: template.size_validation_max_width,
    maxHeight: template.size_validation_max_height,
    multiplier: template.size_validation_multiplier,
    enumValues: template.size_validation_enum,
    aspectRatioMap: template.size_aspect_ratio_map
  }

  // 如果是JSON字符串，解析它
  if (typeof config.enumValues === 'string') {
    try {
      config.enumValues = JSON.parse(config.enumValues)
    } catch (e) {
      console.error('Failed to parse size_validation_enum:', e)
      config.enumValues = []
    }
  }

  // 解析 aspectRatioMap
  if (typeof config.aspectRatioMap === 'string') {
    try {
      config.aspectRatioMap = JSON.parse(config.aspectRatioMap)
    } catch (e) {
      console.error('Failed to parse size_aspect_ratio_map:', e)
      config.aspectRatioMap = {}
    }
  }

  return config
}