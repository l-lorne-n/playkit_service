import type { PlatformModelTemplate, ModelEndpoint } from "@playkit/db"

export interface SizeValidationInfo {
  mode: 'free' | 'multiplier' | 'enum' | 'aspectRatio'
  maxWidth?: number
  maxHeight?: number
  multiplier?: number
  allowedSizes?: string[]
}

/**
 * Format size validation information for display in tooltips
 */
export function formatSizeValidationInfo(info: SizeValidationInfo): string {
  if (!info) return "无尺寸限制"

  switch (info.mode) {
    case 'free':
      if (info.maxWidth && info.maxHeight) {
        return `最大尺寸: ${info.maxWidth}×${info.maxHeight}`
      }
      return "自由尺寸"

    case 'multiplier':
      if (info.multiplier) {
        return `尺寸必须是 ${info.multiplier} 的倍数`
      }
      return "倍数限制"

    case 'enum':
      if (info.allowedSizes && info.allowedSizes.length > 0) {
        if (info.allowedSizes.length <= 5) {
          return `允许尺寸: ${info.allowedSizes.join(', ')}`
        } else {
          return `允许尺寸: ${info.allowedSizes.slice(0, 3).join(', ')} 等 ${info.allowedSizes.length} 种`
        }
      }
      return "指定尺寸列表"

    default:
      return "无尺寸限制"
  }
}

/**
 * Get detailed size validation information for display in tooltip
 */
export function getDetailedSizeValidationInfo(info: SizeValidationInfo): string[] {
  if (!info) return ["无尺寸限制"]

  const details: string[] = []

  switch (info.mode) {
    case 'free':
      details.push("自由尺寸模式")
      if (info.maxWidth && info.maxHeight) {
        details.push(`最大宽度: ${info.maxWidth}px`)
        details.push(`最大高度: ${info.maxHeight}px`)
      } else {
        details.push("无尺寸限制")
      }
      break

    case 'multiplier':
      details.push("倍数限制模式")
      if (info.multiplier) {
        details.push(`宽度和高度必须是 ${info.multiplier} 的倍数`)
        details.push(`例如: ${info.multiplier*20}×${info.multiplier*20}, ${info.multiplier * 30}×${info.multiplier * 20}`)
      }
      break

    case 'enum':
      details.push("指定尺寸模式")
      if (info.allowedSizes && info.allowedSizes.length > 0) {
        details.push("允许的尺寸:")
        info.allowedSizes.forEach(size => {
          details.push(`• ${size}`)
        })
      }
      break
  }

  return details
}

/**
 * Extract size validation info from platform model template
 */
export function extractSizeValidationFromTemplate(template: PlatformModelTemplate): SizeValidationInfo | null {
  if (!template || template.model_type !== 'image') return null

  return {
    mode: (template.size_validation_mode as 'free' | 'multiplier' | 'enum') || 'free',
    maxWidth: template.size_validation_max_width ?? undefined,
    maxHeight: template.size_validation_max_height ?? undefined,
    multiplier: template.size_validation_multiplier != null ? Number(template.size_validation_multiplier) : undefined,
    allowedSizes: template.size_validation_enum || undefined
  }
}

/**
 * Extract size validation info from model endpoint (for game AI tab)
 */
export function extractSizeValidationFromEndpoint(endpoint: ModelEndpoint): SizeValidationInfo | null {
  if (!endpoint || endpoint.model_type !== 'image') return null
  
  return {
    mode: endpoint.size_validation_mode || 'free',
    maxWidth: endpoint.size_validation_max_width ?? undefined,
    maxHeight: endpoint.size_validation_max_height ?? undefined,
    multiplier: endpoint.size_validation_multiplier ?? undefined,
    allowedSizes: endpoint.size_validation_enum || undefined
  }
}