"use client"

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ApiReferenceReact } from '@scalar/api-reference-react'
import '@scalar/api-reference-react/style.css'

type Language = 'en' | 'zh'

export default function ApiReferencePage() {
  const searchParams = useSearchParams()
  const [language, setLanguage] = useState<Language>('en')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const langParam = searchParams.get('language') as Language
    if (langParam === 'zh' || langParam === 'en') {
      setLanguage(langParam)
    }
  }, [searchParams])

  const switchLanguage = (lang: Language) => {
    setLanguage(lang)
    const url = new URL(window.location.href)
    url.searchParams.set('language', lang)
    window.history.pushState({}, '', url.toString())
  }

  const content = {
    en: {
      title: 'PlayKit.ai API Reference',
      description: 'AI model API documentation including chat completion, image generation, audio transcription, and structured object generation.',
      downloadYaml: 'Download OpenAPI Spec (YAML)',
      downloadJson: 'Download OpenAPI Spec (JSON)',
    },
    zh: {
      title: 'PlayKit.ai API 参考文档',
      description: 'AI 模型 API 文档，包括对话补全、图像生成、音频转录和结构化对象生成。',
      downloadYaml: '下载 OpenAPI 规范 (YAML)',
      downloadJson: '下载 OpenAPI 规范 (JSON)',
    }
  }

  const t = content[language]
  const specUrl = `/openapi-${language}.yaml`

  if (!mounted) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-gray-600">Loading...</div>
    </div>
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">
                {t.title}
              </h1>
              {/* Download buttons */}
              <div className="hidden sm:flex gap-2">
                <a
                  href={specUrl}
                  download
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                >
                  {t.downloadYaml}
                </a>
                <a
                  href={`/api/openapi?format=json&language=${language}`}
                  download
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-md text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  {t.downloadJson}
                </a>
              </div>
            </div>

            {/* Language Switcher */}
            <div className="flex gap-2">
              <button
                onClick={() => switchLanguage('en')}
                aria-pressed={language === 'en'}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  language === 'en'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => switchLanguage('zh')}
                aria-pressed={language === 'zh'}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  language === 'zh'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                中文
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scalar API Reference */}
      <div className="scalar-container">
        <ApiReferenceReact
          key={language}
          configuration={{
            spec: {
              url: specUrl,
            },
            theme: 'default',
            layout: 'modern',
            darkMode: false,
            hideModels: false,
            hideDownloadButton: true,
            searchHotKey: 'k',
            showSidebar: true,
            withDefaultFonts: true,
          } as any}
        />
      </div>

      
    </div>
  )
}
