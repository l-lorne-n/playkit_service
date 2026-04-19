"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import { RadioGroup, RadioGroupItem } from "@playkit/ui/radio-group"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"
import {
  Bot,
  Building2,
  Code2,
  Gamepad2,
  GraduationCap,
  Lightbulb,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
} from "lucide-react"
import { cn } from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { submitDeveloperApplication } from "../_actions"
import type { SubmitDeveloperApplicationInput } from "../_schemas"

type OptionDef<Value extends string> = {
  value: Value
  icon?: React.ComponentType<{ className?: string }>
  labelKey: string
}

type StepKey = keyof SubmitDeveloperApplicationInput

type StepDef = {
  key: StepKey
  titleKey: string
  descriptionKey: string
  options: OptionDef<string>[]
}

type ApplicationFormProps = {
  onBack?: () => void
}

const OCCUPATION_OPTIONS: OptionDef<SubmitDeveloperApplicationInput["occupation"]>[] = [
  { value: "student", icon: GraduationCap, labelKey: "student" },
  { value: "indie_developer", icon: Gamepad2, labelKey: "indieDeveloper" },
  { value: "developer", icon: Code2, labelKey: "developer" },
  { value: "enterprise", icon: Building2, labelKey: "enterprise" },
  { value: "planner", icon: Sparkles, labelKey: "planner" },
]

const AI_PURPOSE_OPTIONS: OptionDef<SubmitDeveloperApplicationInput["ai_purpose"]>[] = [
  { value: "embed_ai", icon: Bot, labelKey: "embedAI" },
  { value: "new_gameplay", icon: Lightbulb, labelKey: "newGameplay" },
  { value: "other", icon: MoreHorizontal, labelKey: "other" },
]

const ENGINE_OPTIONS: OptionDef<SubmitDeveloperApplicationInput["engine_preference"]>[] = [
  { value: "unity", labelKey: "unity" },
  { value: "javascript", labelKey: "javascript" },
]

const EXPERIENCE_OPTIONS: OptionDef<SubmitDeveloperApplicationInput["experience_level"]>[] = [
  { value: "experienced", labelKey: "experienced" },
  { value: "no_experience", labelKey: "noExperience" },
]

const REFERRAL_OPTIONS: OptionDef<SubmitDeveloperApplicationInput["referral_source"]>[] = [
  { value: "xiaohongshu", labelKey: "xiaohongshu" },
  { value: "friend", labelKey: "friend" },
  { value: "class", labelKey: "class" },
  { value: "other", icon: MoreHorizontal, labelKey: "otherReferral" },
]

const STEPS: StepDef[] = [
  {
    key: "occupation",
    titleKey: "occupationTitle",
    descriptionKey: "occupationDescription",
    options: OCCUPATION_OPTIONS,
  },
  {
    key: "ai_purpose",
    titleKey: "aiPurposeTitle",
    descriptionKey: "aiPurposeDescription",
    options: AI_PURPOSE_OPTIONS,
  },
  {
    key: "engine_preference",
    titleKey: "engineTitle",
    descriptionKey: "engineDescription",
    options: ENGINE_OPTIONS,
  },
  {
    key: "experience_level",
    titleKey: "experienceTitle",
    descriptionKey: "experienceDescription",
    options: EXPERIENCE_OPTIONS,
  },
  {
    key: "referral_source",
    titleKey: "referralTitle",
    descriptionKey: "referralDescription",
    options: REFERRAL_OPTIONS,
  },
]

type PartialFormData = {
  [K in StepKey]?: SubmitDeveloperApplicationInput[K]
}

export function ApplicationForm({ onBack }: ApplicationFormProps) {
  const t = useTranslations("dashboard.onboarding.application")
  const tOptions = useTranslations("dashboard.onboarding.options")
  const router = useRouter()

  const [stepIdx, setStepIdx] = useState(0)
  const [formData, setFormData] = useState<PartialFormData>({})

  const { run, isPending } = useAction(submitDeveloperApplication, {
    successToast: t("submitSuccess"),
    onSuccess: () => {
      router.refresh()
    },
  })

  const currentStep = STEPS[stepIdx]
  const isLastStep = stepIdx === STEPS.length - 1
  const currentValue = formData[currentStep.key]
  const canProceed = currentValue !== undefined

  const handleSelect = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      [currentStep.key]: value,
    }))
  }

  const handleNext = async () => {
    if (!canProceed) return
    if (!isLastStep) {
      setStepIdx(stepIdx + 1)
      return
    }
    // Guard: form is only considered complete when every step has a value.
    const missing = STEPS.find((s) => formData[s.key] === undefined)
    if (missing) {
      setStepIdx(STEPS.findIndex((s) => s.key === missing.key))
      return
    }
    await run(formData as SubmitDeveloperApplicationInput)
  }

  const handleBack = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1)
    } else if (onBack) {
      onBack()
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Dots progress */}
        <div className="flex items-center justify-center gap-2">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-2 w-6 rounded-full transition-colors",
                i === stepIdx
                  ? "bg-blue-600"
                  : i < stepIdx
                    ? "bg-blue-300"
                    : "bg-muted",
              )}
              aria-hidden
            />
          ))}
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-medium">{t(currentStep.titleKey)}</h3>
            <p className="text-sm text-muted-foreground">
              {t(currentStep.descriptionKey)}
            </p>
          </div>

          <RadioGroup
            value={(currentValue as string | undefined) ?? ""}
            onValueChange={handleSelect}
            className="space-y-2"
          >
            {currentStep.options.map((option) => {
              const Icon = option.icon
              const isSelected = currentValue === option.value
              return (
                <label
                  key={option.value}
                  htmlFor={`${currentStep.key}-${option.value}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-3 transition-colors hover:border-blue-300",
                    isSelected && "border-blue-500 bg-blue-50",
                  )}
                >
                  <RadioGroupItem
                    value={option.value}
                    id={`${currentStep.key}-${option.value}`}
                  />
                  {Icon ? <Icon className="h-5 w-5 text-muted-foreground" aria-hidden /> : null}
                  <Label
                    htmlFor={`${currentStep.key}-${option.value}`}
                    className="flex-1 cursor-pointer text-sm"
                  >
                    {tOptions(option.labelKey)}
                  </Label>
                </label>
              )
            })}
          </RadioGroup>
        </div>

        <div className="flex items-center justify-between border-t pt-4">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={isPending}
          >
            {t("back")}
          </Button>
          <Button onClick={handleNext} disabled={!canProceed || isPending}>
            {isPending ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            {isLastStep ? t("submit") : t("next")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
