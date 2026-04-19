"use client"

import { CheckCircle2, CircleDashed } from "lucide-react"
import { cn } from "@playkit/ui"
import { useTranslations } from "next-intl"
import type { OnboardingStep } from "../_types"

const STEP_ORDER: OnboardingStep[] = [
  "welcome",
  "application",
  "pending",
  "approved",
]

const STEP_LABEL_KEYS: Record<OnboardingStep, string> = {
  welcome: "steps.welcome",
  application: "steps.application",
  pending: "steps.pending",
  approved: "steps.approved",
}

type StepIndicatorProps = {
  current: OnboardingStep
}

export function StepIndicator({ current }: StepIndicatorProps) {
  const t = useTranslations("dashboard.onboarding")
  const currentIdx = STEP_ORDER.indexOf(current)

  return (
    <ol className="flex flex-wrap items-center justify-center gap-2 text-sm">
      {STEP_ORDER.map((step, idx) => {
        const completed = idx < currentIdx
        const active = idx === currentIdx
        return (
          <li key={step} className="flex items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1.5 transition-colors",
                completed && "border-emerald-200 bg-emerald-50 text-emerald-700",
                active && "border-blue-200 bg-blue-50 text-blue-700",
                !active && !completed && "border-border text-muted-foreground",
              )}
            >
              {completed ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              ) : (
                <CircleDashed
                  className={cn(
                    "h-4 w-4",
                    active ? "text-blue-500" : "text-muted-foreground",
                  )}
                  aria-hidden
                />
              )}
              <span className="font-medium">{t(STEP_LABEL_KEYS[step])}</span>
            </div>
            {idx < STEP_ORDER.length - 1 ? (
              <div
                className={cn(
                  "hidden h-px w-6 md:block",
                  idx < currentIdx ? "bg-emerald-300" : "bg-border",
                )}
                aria-hidden
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
