"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import { RadioGroup, RadioGroupItem } from "@playkit/ui/radio-group"
import { Card, CardContent } from "@playkit/ui/card"
import {
  RefreshCw,
  User,
  Gamepad2,
  Code2,
  GraduationCap,
  Sparkles,
  Building2,
  Bot,
  Lightbulb,
  MoreHorizontal
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface DeveloperProfileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete?: () => void
}

const occupationOptions = [
  { value: "student", icon: GraduationCap, labelKey: "student" },
  { value: "indie_developer", icon: Gamepad2, labelKey: "indieDeveloper" },
  { value: "developer", icon: Code2, labelKey: "developer" },
  { value: "enterprise", icon: Building2, labelKey: "enterprise" },
  { value: "planner", icon: Sparkles, labelKey: "planner" }
]

const aiPurposeOptions = [
  { value: "embed_ai", icon: Bot, labelKey: "embedAI" },
  { value: "new_gameplay", icon: Lightbulb, labelKey: "newGameplay" },
  { value: "other", icon: MoreHorizontal, labelKey: "other" }
]

const engineOptions = [
  { value: "unity", labelKey: "unity" },
  { value: "javascript", labelKey: "javascript" }
]

const experienceOptions = [
  { value: "experienced", labelKey: "experienced" },
  { value: "no_experience", labelKey: "noExperience" }
]

const referralOptions = [
  { value: "xiaohongshu", labelKey: "xiaohongshu" },
  { value: "friend", labelKey: "friend" },
  { value: "class", labelKey: "class" },
  { value: "other", labelKey: "otherReferral" }
]

type StepKey = "occupation" | "ai_purpose" | "engine_preference" | "experience_level" | "referral_source"

interface Step {
  key: StepKey
  options: Array<{ value: string; icon?: React.ComponentType<{ className?: string }>; labelKey: string }>
  titleKey: string
}

export function DeveloperProfileDialog({
  open,
  onOpenChange,
  onComplete
}: DeveloperProfileDialogProps) {
  const t = useTranslations("dashboard.profile")
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState(0)

  const [formData, setFormData] = useState({
    occupation: "",
    ai_purpose: "",
    engine_preference: "",
    experience_level: "",
    referral_source: ""
  })

  const steps: Step[] = [
    { key: "occupation", options: occupationOptions, titleKey: "occupationTitle" },
    { key: "ai_purpose", options: aiPurposeOptions, titleKey: "aiPurposeTitle" },
    { key: "engine_preference", options: engineOptions, titleKey: "engineTitle" },
    { key: "experience_level", options: experienceOptions, titleKey: "experienceTitle" },
    { key: "referral_source", options: referralOptions, titleKey: "referralTitle" }
  ]

  const currentStep = steps[step]
  const isLastStep = step === steps.length - 1
  const canProceed = formData[currentStep.key]

  const handleNext = () => {
    if (isLastStep) {
      handleSubmit()
    } else {
      setStep(step + 1)
    }
  }

  const handleBack = () => {
    if (step > 0) {
      setStep(step - 1)
    }
  }

  const handleSubmit = async () => {
    setLoading(true)
    try {
      // 转换表单数据为 API 期望的格式
      const responses = {
        occupation: formData.occupation || undefined,
        engine_preference: formData.engine_preference || undefined,
        ai_purpose: formData.ai_purpose ? [formData.ai_purpose] : undefined,
        referral_source: formData.referral_source || undefined,
        // 经验级别映射：experienced = 3年以上，no_experience = 0年
        experience_years: formData.experience_level === "experienced" ? 5 : 0,
      }

      const response = await fetch("/api/survey/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          responses
        })
      })

      const data = await response.json()

      if (data.success) {
        toast.success(t("saveSuccess"))
        onComplete?.()
        onOpenChange(false)
      } else {
        toast.error(data.error || t("saveFailed"))
      }
    } catch (error) {
      console.error("Failed to submit:", error)
      toast.error(t("saveFailed"))
    } finally {
      setLoading(false)
    }
  }

  const handleOptionSelect = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      [currentStep.key]: value
    }))
  }

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !loading) {
      // 关闭时重置状态
      setStep(0)
      setFormData({
        occupation: "",
        ai_purpose: "",
        engine_preference: "",
        experience_level: "",
        referral_source: ""
      })
    }
    onOpenChange(newOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        {/* 进度指示器 */}
        <div className="flex items-center justify-center space-x-2 py-2">
          {steps.map((_, i) => (
            <div
              key={i}
              className={cn(
                "w-2 h-2 rounded-full transition-colors",
                i === step
                  ? "bg-primary"
                  : i < step
                    ? "bg-primary/50"
                    : "bg-muted"
              )}
            />
          ))}
        </div>

        {/* 当前问题 */}
        <div className="py-4">
          <h3 className="text-lg font-medium mb-4">{t(currentStep.titleKey)}</h3>

          <RadioGroup
            value={formData[currentStep.key]}
            onValueChange={handleOptionSelect}
            className="space-y-3"
          >
            {currentStep.options.map((option) => {
              const Icon = option.icon
              const isSelected = formData[currentStep.key] === option.value
              return (
                <Card
                  key={option.value}
                  className={cn(
                    "cursor-pointer transition-all hover:border-blue-300",
                    isSelected && "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                  )}
                  onClick={() => handleOptionSelect(option.value)}
                >
                  <CardContent className="flex items-center space-x-3 p-4">
                    <RadioGroupItem value={option.value} id={option.value} />
                    {Icon && <Icon className="w-5 h-5 text-gray-600 dark:text-gray-400" />}
                    <Label htmlFor={option.value} className="cursor-pointer flex-1">
                      {t(`options.${option.labelKey}`)}
                    </Label>
                  </CardContent>
                </Card>
              )
            })}
          </RadioGroup>
        </div>

        <DialogFooter className="flex justify-between sm:justify-between">
          <div>
            {step > 0 && (
              <Button variant="outline" onClick={handleBack} disabled={loading}>
                {t("back")}
              </Button>
            )}
          </div>
          <Button onClick={handleNext} disabled={!canProceed || loading}>
            {loading && <RefreshCw className="w-4 h-4 mr-2 animate-spin" />}
            {isLastStep ? t("complete") : t("next")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
