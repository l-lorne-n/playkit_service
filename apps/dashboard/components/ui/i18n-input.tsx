"use client"

import { useState, useCallback, useMemo } from "react"
import { Check, ChevronDown, Globe } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Textarea } from "@playkit/ui/textarea"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@playkit/ui/dropdown-menu"
import { Badge } from "@playkit/ui/badge"
import { locales, defaultLocale } from "@/i18n/config"
import {
  type I18nValue,
  getLocaleName,
  parseI18nValue,
  hasLocaleValue,
  migrateToI18n,
} from "@/lib/i18n-utils"

export interface I18nInputProps {
  /** 当前值，可以是多语言 JSON 对象、JSON 字符串或普通字符串 */
  value: I18nValue | string | null | undefined
  /** 值变化回调，返回多语言 JSON 对象 */
  onChange: (value: I18nValue) => void
  /** 输入框占位符 */
  placeholder?: string
  /** 是否使用多行文本框 */
  multiline?: boolean
  /** 多行时的最小行数 */
  rows?: number
  /** 自定义类名 */
  className?: string
  /** 是否禁用 */
  disabled?: boolean
  /** 最大长度 */
  maxLength?: number
  /** 自定义语言列表（默认从 i18n/config.ts 读取） */
  customLocales?: readonly string[]
  /** 标签文本 */
  label?: string
  /** ID 属性 */
  id?: string
}

/**
 * 多语言输入组件
 *
 * 用于在管理后台输入需要多语言支持的动态内容。
 * 支持下拉选择语言，显示各语言填写状态。
 * 输出 JSON 格式：{"zh-CN": "...", "en": "...", ...}
 */
export function I18nInput({
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  className,
  disabled = false,
  maxLength,
  customLocales,
  label,
  id,
}: I18nInputProps) {
  // 使用自定义语言列表或默认语言列表
  const availableLocales = customLocales || locales

  // 当前选中的编辑语言
  const [currentLocale, setCurrentLocale] = useState<string>(defaultLocale)

  // 解析并标准化当前值
  const normalizedValue = useMemo<I18nValue>(() => {
    if (!value) {
      return {}
    }
    if (typeof value === 'string') {
      // 可能是 JSON 字符串或普通字符串
      const parsed = parseI18nValue(value)
      if (parsed) {
        return parsed
      }
      // 普通字符串，迁移为多语言格式
      return migrateToI18n(value, defaultLocale)
    }
    return value
  }, [value])

  // 当前语言的文本值
  const currentText = normalizedValue[currentLocale] || ''

  // 处理输入变化
  const handleInputChange = useCallback((newText: string) => {
    const newValue: I18nValue = {
      ...normalizedValue,
      [currentLocale]: newText,
    }
    onChange(newValue)
  }, [normalizedValue, currentLocale, onChange])

  // 切换语言
  const handleLocaleChange = useCallback((locale: string) => {
    setCurrentLocale(locale)
  }, [])

  // 各语言填写状态
  const localeStatuses = useMemo(() => {
    return availableLocales.map(locale => ({
      locale,
      name: getLocaleName(locale),
      filled: hasLocaleValue(normalizedValue, locale),
    }))
  }, [availableLocales, normalizedValue])

  // 当前选中语言的显示信息
  const currentLocaleInfo = localeStatuses.find(s => s.locale === currentLocale)

  // 输入框的通用属性
  const inputProps = {
    id,
    value: currentText,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      handleInputChange(e.target.value)
    },
    placeholder: placeholder,
    disabled,
    maxLength,
    className: cn("flex-1", className),
  }

  return (
    <div className="space-y-2">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-gray-700">
          {label}
        </label>
      )}

      {/* 语言选择器和输入框 */}
      <div className="flex items-start gap-2">
        {/* 当 i18n 的语言多于 4 个时启用下拉选择，禁用胶囊选择 */}
        {/* <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5 h-9 px-3"
              disabled={disabled}
            >
              <Globe className="h-3.5 w-3.5 text-gray-500" />
              <span className="text-sm">{currentLocaleInfo?.name}</span>
              {currentLocaleInfo?.filled && (
                <Check className="h-3 w-3 text-green-600" />
              )}
              <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[140px]">
            {localeStatuses.map(({ locale, name, filled }) => (
              <DropdownMenuItem
                key={locale}
                onClick={() => handleLocaleChange(locale)}
                className={cn(
                  "flex items-center justify-between gap-2",
                  locale === currentLocale && "bg-gray-100"
                )}
              >
                <span>{name}</span>
                {filled ? (
                  <Check className="h-4 w-4 text-green-600" />
                ) : (
                  <span className="text-xs text-gray-400">未填写</span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu> */}

        {/* 输入框 */}
        {multiline ? (
          <Textarea {...inputProps} rows={rows} />
        ) : (
          <Input {...inputProps} />
        )}
      </div>

      {/* 语言填写状态提示 */}
      <div className="flex flex-wrap gap-1.5">
        {localeStatuses.map(({ locale, name, filled }) => (
          <Badge
            key={locale}
            variant={filled ? "secondary" : "outline"}
            className={cn(
              "text-xs cursor-pointer transition-colors",
              locale === currentLocale && "ring-1 ring-primary",
              filled ? "bg-green-50 text-green-700 border-green-200" : "text-gray-500"
            )}
            onClick={() => !disabled && handleLocaleChange(locale)}
          >
            {name}
            {filled && <Check className="ml-1 h-3 w-3" />}
          </Badge>
        ))}
      </div>
    </div>
  )
}

export default I18nInput
