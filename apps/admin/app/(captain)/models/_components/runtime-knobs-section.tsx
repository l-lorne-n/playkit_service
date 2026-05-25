"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Slider,
  Switch,
} from "@playkit/ui"
import { toast } from "sonner"
import type { ModelRowVM, BindingRowVM } from "../_types"
import {
  resetBindingOverrideAction,
  resetModelOverrideAction,
  toggleBindingAction,
  toggleModelGroupActiveAction,
  updateBindingWeightAction,
  updateModelGroupFailoverAction,
} from "../_actions"

type Props = { models: ModelRowVM[] }

/**
 * Section B — runtime knobs.
 *
 * Each model is one card. Inside the card:
 *  - per-binding row: toggle (Redis kill switch), weight slider (Redis), reset.
 *  - model-level row: enable toggle (Redis), "Override failover…" dialog, reset.
 *
 * Optimistic UI: we don't mutate locally — instead we await the action, show a
 * toast, and rely on Next's `updateTag("models")` + `revalidatePath("/models")`
 * (server-side) to re-render. This keeps the "effective" state honest.
 */
export function RuntimeKnobsSection({ models }: Props) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-amber-50/50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
        运行时旋钮直接写 Redis override 层。变更对 routing-table 立即生效（cache
        会在动作完成后失效）。结构性变更请改 catalog 源码后发 PR。
      </div>
      {models.map((m) => (
        <ModelRuntimeCard key={m.modelName} model={m} />
      ))}
    </div>
  )
}

function ModelRuntimeCard({ model }: { model: ModelRowVM }) {
  const modelEnabled = model.override.enabled ?? true
  const customisedAtModel =
    model.override.enabled !== undefined ||
    model.override.failoverEnabled !== undefined ||
    model.override.failoverMaxAttempts !== undefined ||
    model.override.failoverDelayMs !== undefined

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">{model.modelName}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {model.bindings.length} bindings ·{" "}
              {customisedAtModel ? "model 级 override 生效" : "model 级使用 catalog 默认"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ModelToggle modelName={model.modelName} initial={modelEnabled} />
            <FailoverDialogButton model={model} />
            <ResetModelOverrideButton
              modelName={model.modelName}
              disabled={!customisedAtModel}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {model.bindings.map((b) => (
          <BindingRow key={b.code} binding={b} />
        ))}
      </CardContent>
    </Card>
  )
}

function ModelToggle({
  modelName,
  initial,
}: {
  modelName: string
  initial: boolean
}) {
  const [enabled, setEnabled] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()

  React.useEffect(() => {
    setEnabled(initial)
  }, [initial])

  const handle = (next: boolean) => {
    setEnabled(next)
    startTransition(async () => {
      const r = await toggleModelGroupActiveAction({
        modelName,
        enabled: next,
      })
      if (r.ok) {
        toast.success(`模型 ${modelName} 已${next ? "启用" : "停用"}`)
      } else {
        setEnabled(!next)
        toast.error(r.message ||"切换失败")
      }
    })
  }

  return (
    <div className="flex items-center gap-2">
      <Label className="text-xs">模型开关</Label>
      <Switch checked={enabled} onCheckedChange={handle} disabled={pending} />
    </div>
  )
}

function BindingRow({ binding }: { binding: BindingRowVM }) {
  const initialEnabled = binding.override.enabled ?? binding.defaultEnabled
  const initialWeight = binding.override.weight ?? binding.defaultWeight
  const customised =
    binding.override.enabled !== undefined ||
    binding.override.weight !== undefined

  const [enabled, setEnabled] = React.useState(initialEnabled)
  const [weight, setWeight] = React.useState(initialWeight)
  const [pending, startTransition] = React.useTransition()

  // Re-sync if the loader rehydrates after a save.
  React.useEffect(() => {
    setEnabled(initialEnabled)
    setWeight(initialWeight)
  }, [initialEnabled, initialWeight])

  const onToggle = (next: boolean) => {
    setEnabled(next)
    startTransition(async () => {
      const r = await toggleBindingAction({ code: binding.code, enabled: next })
      if (r.ok) toast.success(`${binding.code} ${next ? "启用" : "停用"}`)
      else {
        setEnabled(!next)
        toast.error(r.message ||"切换失败")
      }
    })
  }

  const onWeightCommit = (next: number) => {
    if (next === initialWeight) return
    startTransition(async () => {
      const r = await updateBindingWeightAction({
        code: binding.code,
        weight: next,
      })
      if (r.ok) toast.success(`${binding.code} 权重 ${next}`)
      else {
        setWeight(initialWeight)
        toast.error(r.message ||"更新权重失败")
      }
    })
  }

  const onReset = () => {
    startTransition(async () => {
      const r = await resetBindingOverrideAction({ code: binding.code })
      if (r.ok) toast.success(`${binding.code} 已恢复 catalog 默认`)
      else toast.error(r.message ||"重置失败")
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
      <div className="min-w-[200px] flex-1">
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
          {binding.code}
        </code>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">
            {binding.providerName}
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
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Label className="text-xs">启用</Label>
        <Switch
          checked={enabled}
          onCheckedChange={onToggle}
          disabled={pending}
        />
      </div>

      <div className="flex min-w-[220px] items-center gap-2">
        <Label className="text-xs w-12 shrink-0">权重</Label>
        <Slider
          min={0}
          max={100}
          step={1}
          value={[weight]}
          onValueChange={(v) => setWeight(v[0] ?? 0)}
          onValueCommit={(v) => onWeightCommit(v[0] ?? 0)}
          disabled={pending}
          className="flex-1"
        />
        <span className="w-8 text-right text-xs tabular-nums">{weight}</span>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onReset}
        disabled={pending || !customised}
      >
        恢复默认
      </Button>
    </div>
  )
}

function ResetModelOverrideButton({
  modelName,
  disabled,
}: {
  modelName: string
  disabled: boolean
}) {
  const [pending, startTransition] = React.useTransition()
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled || pending}
      onClick={() => {
        startTransition(async () => {
          const r = await resetModelOverrideAction({ modelName })
          if (r.ok) toast.success(`${modelName} model override 已清除`)
          else toast.error(r.message ||"重置失败")
        })
      }}
    >
      重置 model override
    </Button>
  )
}

function FailoverDialogButton({ model }: { model: ModelRowVM }) {
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const effEnabled =
    model.override.failoverEnabled ?? model.failoverDefault.enabled
  const effMax =
    model.override.failoverMaxAttempts ?? model.failoverDefault.maxAttempts
  const effDelay =
    model.override.failoverDelayMs ?? model.failoverDefault.delayMs

  const [enabled, setEnabled] = React.useState(effEnabled)
  const [maxAttempts, setMaxAttempts] = React.useState(effMax)
  const [delayMs, setDelayMs] = React.useState(effDelay)

  React.useEffect(() => {
    if (open) {
      setEnabled(effEnabled)
      setMaxAttempts(effMax)
      setDelayMs(effDelay)
    }
  }, [open, effEnabled, effMax, effDelay])

  const save = () => {
    startTransition(async () => {
      const r = await updateModelGroupFailoverAction({
        modelName: model.modelName,
        failoverEnabled: enabled,
        maxAttempts,
        delayMs,
      })
      if (r.ok) {
        toast.success(`${model.modelName} failover 已更新`)
        setOpen(false)
      } else {
        toast.error(r.message ||"保存失败")
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        Failover…
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>覆盖 failover 配置 · {model.modelName}</DialogTitle>
          <DialogDescription>
            目录默认：enabled={String(model.failoverDefault.enabled)},
            maxAttempts={model.failoverDefault.maxAttempts}, delayMs=
            {model.failoverDefault.delayMs}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>启用 failover</Label>
            <Switch
              checked={enabled}
              onCheckedChange={setEnabled}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="failover-max">最大重试次数</Label>
            <Input
              id="failover-max"
              type="number"
              min={1}
              max={10}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Number(e.target.value) || 1)}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="failover-delay">重试间隔（毫秒）</Label>
            <Input
              id="failover-delay"
              type="number"
              min={0}
              max={60000}
              value={delayMs}
              onChange={(e) => setDelayMs(Number(e.target.value) || 0)}
              disabled={pending}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={pending}
          >
            取消
          </Button>
          <Button type="button" onClick={save} disabled={pending}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
