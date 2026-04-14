"use client"

import * as React from "react"
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@playkit/ui"
import type { ProviderMeta, TemplateRow } from "../_types"

type Props = {
  templates: TemplateRow[]
  providers: ProviderMeta[]
}

export function ProvidersTab({ templates, providers }: Props) {
  const stats = React.useMemo(() => {
    const counts = new Map<string, { total: number; active: number }>()
    for (const p of providers)
      counts.set(p.key, { total: 0, active: 0 })
    for (const t of templates) {
      const entry = counts.get(t.provider) ?? { total: 0, active: 0 }
      entry.total += 1
      if (t.isActive) entry.active += 1
      counts.set(t.provider, entry)
    }
    return providers
      .map((p) => ({
        ...p,
        ...counts.get(p.key)!,
      }))
      .sort((a, b) => a.key.localeCompare(b.key))
  }, [templates, providers])

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        下列 Provider 来自系统预定义列表。模板数量反映当前已注册到此 Provider 的平台模板。
      </p>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.key}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-base font-medium">
                <span>{s.name}</span>
                {s.native ? (
                  <Badge variant="outline" className="text-xs">
                    Native
                  </Badge>
                ) : null}
              </CardTitle>
              <p className="font-mono text-xs text-muted-foreground">{s.key}</p>
            </CardHeader>
            <CardContent>
              <div className="flex items-baseline gap-4">
                <div>
                  <div className="text-2xl font-bold">{s.total}</div>
                  <div className="text-xs text-muted-foreground">模板总数</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-green-600">
                    {s.active}
                  </div>
                  <div className="text-xs text-muted-foreground">活跃模板</div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {s.supportedModelTypes.map((t) => (
                  <Badge key={t} variant="secondary" className="text-xs">
                    {t}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
