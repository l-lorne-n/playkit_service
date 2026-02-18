"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { ExternalLink, Loader2, FolderCode } from "lucide-react"
import { useTranslations, useLocale } from "next-intl"

interface SDKExample {
  id: string
  title: string
  description: string | { zh?: string; en?: string }
  github_url: string
}

interface SDKExamplesData {
  javascript: SDKExample[]
  unity: SDKExample[]
  godot: SDKExample[]
  unreal: SDKExample[]
}

interface ExamplesSectionProps {
  platform: string
}

function parseI18nText(text: string | { zh?: string; en?: string } | undefined, locale: string): string {
  if (!text) return ''
  if (typeof text === 'string') return text
  return text[locale as keyof typeof text] || text['en'] || Object.values(text)[0] || ''
}

export function ExamplesSection({ platform }: ExamplesSectionProps) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()
  const [examples, setExamples] = useState<SDKExample[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchExamples = async () => {
      setLoading(true)
      try {
        const response = await fetch('/sdk-examples.json')
        if (response.ok) {
          const data: SDKExamplesData = await response.json()
          setExamples(data[platform as keyof SDKExamplesData] || [])
        }
      } catch (error) {
        console.error('Failed to fetch SDK examples:', error)
        setExamples([])
      } finally {
        setLoading(false)
      }
    }

    fetchExamples()
  }, [platform])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
        <Loader2 className="w-4 h-4 animate-spin" />
        {t("loading")}
      </div>
    )
  }

  if (examples.length === 0) {
    return null
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h4 className="font-semibold text-sm flex items-center gap-2">
          <FolderCode className="w-4 h-4" />
          {t("exampleProjects")}
        </h4>
        <p className="text-sm text-muted-foreground">
          {t("exampleProjectsDesc")}
        </p>
      </div>

      <div className="grid gap-3">
        {examples.map((example) => (
          <div
            key={example.id}
            className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
          >
            <div className="space-y-0.5">
              <div className="font-medium text-sm">{example.title}</div>
              <div className="text-xs text-muted-foreground">
                {parseI18nText(example.description, locale)}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(example.github_url, '_blank')}
            >
              <ExternalLink className="w-3 h-3 mr-1" />
              GitHub
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
