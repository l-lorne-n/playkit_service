export const locales = ['en', 'zh-CN', 'zh-TW'] as const
export const defaultLocale = 'zh-CN' as const
export type Locale = (typeof locales)[number]
