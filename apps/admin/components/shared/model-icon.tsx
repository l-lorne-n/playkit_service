"use client"

import { cn } from "@playkit/ui"
import { Bot } from "lucide-react"
import Image from "next/image"

interface ModelIconProps {
  icon?: string | null
  iconUrl?: string | null
  provider?: string
  modelName?: string
  className?: string
}

// 根据provider获取对应的lobe-icons图标名称
const getProviderIcon = (provider: string): string | null => {
  const providerIconMap: Record<string, string> = {
    'openai': 'openai',
    'anthropic': 'claude',
    'google': 'google',
    'deepseek': 'deepseek',
    'zhipu': 'zhipu',
    'qwen': 'qwen',
    'moonshot': 'moonshot',
    'baichuan': 'baichuan',
    'minimax': 'minimax',
    'stepfun': 'stepfun',
    'cohere': 'cohere',
    'mistral': 'mistral',
    'together': 'together',
    'perplexity': 'perplexity',
    'ollama': 'ollama',
    'groq': 'groq',
    'huggingface': 'huggingface',
    'replicate': 'replicate',
    'flux': 'flux',
    'tripo': 'tripo'
  }
  
  return providerIconMap[provider.toLowerCase()] || null
}

export function ModelIcon({ icon, iconUrl, provider, modelName, className }: ModelIconProps) {
  // 优先使用指定的图标，其次使用provider默认图标
  const iconName = icon || iconUrl || (provider ? getProviderIcon(provider) : null)
  
  if (!iconName) {
    // 如果没有合适的图标，显示默认的Bot图标
    return (
      <Bot className={cn("h-4 w-4 text-gray-500", className)} />
    )
  }

  // 使用 lobe-icons 的 CDN 链接显示 SVG 图标
  return (
    <div className={cn("h-4 w-4 relative", className)} title={`${provider} - ${modelName}`}>
      <Image
        src={`https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/${iconName}.svg`}
        alt={`${provider} icon`}
        fill
        className="object-contain"
        onError={(e) => {
          // 如果图标加载失败，替换为默认图标
          e.currentTarget.style.display = 'none'
          const parent = e.currentTarget.parentElement
          if (parent) {
            parent.innerHTML = `<svg class="h-full w-full text-gray-500" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>`
          }
        }}
      />
    </div>
  )
}

// 使用本地SVG文件的版本（如果需要离线使用）
export function LocalModelIcon({ icon, iconUrl, provider, modelName, className }: ModelIconProps) {
  // 优先使用指定的图标，其次使用provider默认图标
  const iconName = icon || iconUrl || (provider ? getProviderIcon(provider) : null)
  
  if (!iconName) {
    return (
      <Bot className={cn("h-4 w-4 text-gray-500", className)} />
    )
  }

  try {
    // 尝试动态导入本地的 SVG 文件
    return (
      <div className={cn("h-4 w-4 relative", className)} title={`${provider} - ${modelName}`}>
        <Image
          src={`/icons/${iconName}.svg`}
          alt={`${provider} icon`}
          fill
          className="object-contain"
          onError={() => {
            // 如果本地图标不存在，显示默认图标
            console.warn(`Icon not found: ${iconName}`)
          }}
        />
      </div>
    )
  } catch (error) {
    console.warn(`Failed to load icon: ${iconName}`, error)
    return (
      <Bot className={cn("h-4 w-4 text-gray-500", className)} />
    )
  }
}