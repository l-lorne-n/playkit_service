// admin 永远只保留中文版本 —— 不走 message catalog，UI 文案直接用中文字符串
export const locales = ['zh-CN'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'zh-CN'
