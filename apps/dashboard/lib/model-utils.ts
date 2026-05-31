import { MessageSquare, Image, Mic, Volume2, Box } from "lucide-react"
import type { LucideIcon } from "lucide-react"

// 模型类型定义
export type ModelType = 'text' | 'image' | 'transcription' | 'tts' | '3d'

/**
 * 获取模型类型对应的图标组件
 */
export function getModelTypeIcon(type: string): LucideIcon {
  switch (type) {
    case 'text':
      return MessageSquare
    case 'image':
      return Image
    case 'transcription':
      return Mic
    case 'tts':
      return Volume2
    case '3d':
      return Box
    default:
      return MessageSquare
  }
}

/**
 * 获取模型类型的中文标签
 */
export function getModelTypeLabel(type: string): string {
  switch (type) {
    case 'text':
      return '文本对话'
    case 'image':
      return '图像生成'
    case 'transcription':
      return '语音转文字'
    case 'tts':
      return '文字转语音'
    case '3d':
      return '3D生成'
    default:
      return '未知类型'
  }
}

/**
 * 获取模型类型的场景描述
 */
export function getModelTypeDescription(type: string): string {
  switch (type) {
    case 'text':
      return '适用于聊天、问答、文本生成等场景'
    case 'image':
      return '适用于图像生成、图片创作等场景'
    case 'transcription':
      return '适用于语音识别、音频转文字等场景'
    case 'tts':
      return '适用于语音播报、配音、语音互动等场景'
    case '3d':
      return '适用于3D模型生成等场景'
    default:
      return ''
  }
}

/**
 * 获取模型类型的排序权重
 */
export function getModelTypeOrder(type: string): number {
  const order: Record<string, number> = {
    'text': 0,
    'image': 1,
    'transcription': 2,
    'tts': 3,
    '3d': 4
  }
  return order[type] ?? 99
}

/**
 * 按模型类型排序数组
 */
export function sortByModelType<T extends { model_type?: string; modelType?: string }>(models: T[]): T[] {
  return [...models].sort((a, b) => {
    const typeA = a.model_type || a.modelType || 'text'
    const typeB = b.model_type || b.modelType || 'text'
    return getModelTypeOrder(typeA) - getModelTypeOrder(typeB)
  })
}
