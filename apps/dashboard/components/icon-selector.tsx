"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { Badge } from "@playkit/ui/badge"
import { ModelIcon } from "@/components/model-icon"
import { SearchIcon, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@playkit/ui/dialog"

interface IconSelectorProps {
  value?: string | null
  onChange: (iconName: string | null) => void
  className?: string
}

// 常用的AI模型提供商图标
const POPULAR_ICONS = [
  { name: 'openai', label: 'OpenAI' },
  { name: 'claude', label: 'Claude (Anthropic)' },
  { name: 'google', label: 'Google' },
  { name: 'deepseek', label: 'DeepSeek' },
  { name: 'zhipu', label: '智谱清言' },
  { name: 'qwen', label: '通义千问' },
  { name: 'moonshot', label: 'Moonshot' },
  { name: 'baichuan', label: '百川智能' },
  { name: 'minimax', label: 'MiniMax' },
  { name: 'stepfun', label: '阶跃星辰' },
  { name: 'cohere', label: 'Cohere' },
  { name: 'mistral', label: 'Mistral AI' },
  { name: 'groq', label: 'Groq' },
  { name: 'ollama', label: 'Ollama' },
  { name: 'huggingface', label: 'Hugging Face' },
  { name: 'replicate', label: 'Replicate' },
  { name: 'together', label: 'Together AI' },
  { name: 'perplexity', label: 'Perplexity' },
]

// 所有可用图标（基于lobe-icons的实际图标列表的一个子集）
const ALL_ICONS = [
  ...POPULAR_ICONS,
  { name: 'ai21', label: 'AI21 Labs' },
  { name: 'ai360', label: '360智脑' },
  { name: 'ai302', label: 'AI302' },
  { name: 'alibaba', label: '阿里巴巴' },
  { name: 'kimi', label: 'kimi' },
  { name: 'flux', label: 'flux' },
  { name: 'yi', label: 'yi' },
  { name: 'tripo', label: 'Tripo' },

  // { name: 'amazon', label: 'Amazon' },
  { name: 'azure', label: 'Azure' },
  { name: 'bytedance', label: '字节跳动' },
  { name: 'chatglm', label: 'ChatGLM' },
  { name: 'kolors', label: 'kolors' },

  // { name: 'chatgpt', label: 'ChatGPT' },
  { name: 'dify', label: 'Dify' },
  { name: 'fireworks', label: 'Fireworks AI' },
  { name: 'github', label: 'GitHub' },
  { name: 'langchain', label: 'LangChain' },
  { name: 'meta', label: 'Meta' },
  { name: 'microsoft', label: 'Microsoft' },
    { name: 'midjourney', label: 'Midjourney' },
  { name: 'nvidia', label: 'NVIDIA' },
  { name: 'openrouter', label: 'OpenRouter' },
  { name: 'stability', label: 'Stability AI' },
  { name: 'tencent', label: '腾讯' },
  // { name: 'x', label: 'X (Twitter)' },
]

export function IconSelector({ value, onChange, className }: IconSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const t = useTranslations("dashboard.iconSelector")

  const filteredIcons = ALL_ICONS.filter(icon =>
    icon.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    icon.label.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleSelect = (iconName: string) => {
    onChange(iconName)
    setIsOpen(false)
  }

  const handleClear = () => {
    onChange(null)
    setIsOpen(false)
  }

  return (
    <div className={className}>
      <Label htmlFor="icon">{t("label")}</Label>
      <div className="flex items-center gap-2 mt-1">
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="h-10 px-3 justify-start"
            >
              {value ? (
                <div className="flex items-center gap-2">
                  <ModelIcon
                    icon={value}
                    className="h-4 w-4"
                  />
                  <span className="text-sm">{value}</span>
                </div>
              ) : (
                <span className="text-muted-foreground">{t("selectIcon")}</span>
              )}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle>{t("dialogTitle")}</DialogTitle>
              <DialogDescription>
                {t("dialogDescription")}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 flex-1 overflow-hidden flex flex-col">
              {/* 搜索框 */}
              <div className="relative">
                <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t("searchPlaceholder")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* 清除选择 */}
              {value && (
                <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                  <div className="flex items-center gap-2">
                    <ModelIcon icon={value} className="h-5 w-5" />
                    <span className="text-sm font-medium">{t("currentSelection", { name: value })}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClear}
                  >
                    <X className="h-4 w-4" />
                    {t("clear")}
                  </Button>
                </div>
              )}

              {/* 热门图标 */}
              {!searchTerm && (
                <div>
                  <h4 className="text-sm font-medium mb-3 text-foreground">{t("popularSection")}</h4>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {POPULAR_ICONS.map((icon) => (
                      <button
                        key={icon.name}
                        type="button"
                        onClick={() => handleSelect(icon.name)}
                        className="flex flex-col items-center gap-1 p-3 rounded-lg border hover:bg-accent hover:border-blue-300 transition-colors"
                        title={icon.label}
                      >
                        <ModelIcon icon={icon.name} className="h-6 w-6" />
                        <span className="text-xs text-muted-foreground truncate w-full text-center">
                          {icon.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 所有图标 */}
              <div className="flex-1 overflow-hidden flex flex-col">
                <h4 className="text-sm font-medium mb-3 text-foreground">
                  {searchTerm ? t("searchResults", { count: filteredIcons.length }) : t("allSection")}
                </h4>
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 p-1">
                    {filteredIcons.map((icon) => (
                      <button
                        key={icon.name}
                        type="button"
                        onClick={() => handleSelect(icon.name)}
                        className="flex flex-col items-center gap-1 p-3 rounded-lg border hover:bg-accent hover:border-blue-300 transition-colors"
                        title={icon.label}
                      >
                        <ModelIcon icon={icon.name} className="h-6 w-6" />
                        <span className="text-xs text-muted-foreground truncate w-full text-center">
                          {icon.name}
                        </span>
                      </button>
                    ))}
                  </div>

                  {filteredIcons.length === 0 && searchTerm && (
                    <div className="text-center py-8 text-muted-foreground">
                      <SearchIcon className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                      <p>{t("noResults")}</p>
                      <p className="text-sm">{t("noResultsHint")}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* 当前图标显示 */}
        {value && (
          <div className="flex items-center gap-1">
            <ModelIcon icon={value} className="h-4 w-4" />
            <Badge variant="secondary" className="text-xs">
              {value}
            </Badge>
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground mt-1">
        {t("helperText")}
      </p>
    </div>
  )
}
