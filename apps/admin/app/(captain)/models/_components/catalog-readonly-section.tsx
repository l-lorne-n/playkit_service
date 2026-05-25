"use client"

import * as React from "react"
import {
  Badge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import { MODEL_TYPE_LABEL, type ModelRowVM } from "../_types"

type Props = { models: ModelRowVM[] }

/**
 * Section A — read-only catalog view.
 *
 * Shows the projection of `ALL_MODELS` + each binding's catalog-default
 * weight/enabled. The `model_display` overlay is also shown (badge, marketing
 * display order) so reviewers can see the effective UX without context-
 * switching to Section C.
 *
 * Variants are surfaced as a small `variants:` chip when present. Image and
 * audio input flags are intentionally NOT rendered here — they're rarely
 * read by humans and clutter the row. Use the catalog source if needed.
 */
export function CatalogReadonlySection({ models }: Props) {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
        本节为代码目录的只读镜像。每个 binding 的运行时开关、权重，请前往“运行时旋钮”页。
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[220px]">模型</TableHead>
            <TableHead>说明</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>展示</TableHead>
            <TableHead>Bindings</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {models.map((m) => {
            const recommended = m.display?.is_recommended ?? false
            const badge = m.display?.badge_text ?? null
            const order = m.display?.display_order ?? 0
            const descRaw = m.display?.description_override ?? m.description
            return (
              <TableRow key={m.modelName}>
                <TableCell className="align-top">
                  <div className="font-medium">{m.modelName}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {m.series && (
                      <Badge variant="outline" className="text-xs">
                        {m.series}
                      </Badge>
                    )}
                    {m.variantKinds.length > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        variants: {m.variantKinds.join(", ")}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="max-w-[420px] align-top">
                  <p className="line-clamp-3 text-sm text-muted-foreground">
                    {descRaw}
                  </p>
                </TableCell>
                <TableCell className="align-top text-sm">
                  {MODEL_TYPE_LABEL[m.modelType]}
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex flex-wrap items-center gap-1">
                    {recommended && (
                      <Badge variant="default" className="text-xs">
                        推荐
                      </Badge>
                    )}
                    {badge && (
                      <Badge variant="outline" className="text-xs">
                        {badge}
                      </Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      order={order}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  <ul className="space-y-1 text-sm">
                    {m.bindings.map((b) => {
                      const overrideEnabled = b.override.enabled
                      const overrideWeight = b.override.weight
                      const effEnabled = overrideEnabled ?? b.defaultEnabled
                      const effWeight = overrideWeight ?? b.defaultWeight
                      const customised =
                        overrideEnabled !== undefined ||
                        overrideWeight !== undefined
                      return (
                        <li
                          key={b.code}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                            {b.code}
                          </code>
                          <Badge
                            variant={effEnabled ? "default" : "destructive"}
                            className="text-xs"
                          >
                            {effEnabled ? "启用" : "停用"}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            w={effWeight}
                          </span>
                          {customised ? (
                            <Badge variant="outline" className="text-xs">
                              已覆盖
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-xs">
                              原始
                            </Badge>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
