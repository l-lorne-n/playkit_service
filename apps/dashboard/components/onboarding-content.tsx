"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@playkit/ui/button"
import { Label } from "@playkit/ui/label"
import { RadioGroup, RadioGroupItem } from "@playkit/ui/radio-group"
import { Card, CardContent } from "@playkit/ui/card"
import {
  RefreshCw,
  Gamepad2,
  Code2,
  GraduationCap,
  Sparkles,
  Building2,
  Bot,
  Lightbulb,
  MoreHorizontal,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const occupationOptions = [
  { value: "student", icon: GraduationCap, labelKey: "student" },
  { value: "indie_developer", icon: Gamepad2, labelKey: "indieDeveloper" },
  { value: "developer", icon: Code2, labelKey: "developer" },
  { value: "enterprise", icon: Building2, labelKey: "enterprise" },
  { value: "planner", icon: Sparkles, labelKey: "planner" },
]

const aiPurposeOptions = [
  { value: "embed_ai", icon: Bot, labelKey: "embedAI" },
  { value: "new_gameplay", icon: Lightbulb, labelKey: "newGameplay" },
  { value: "other", icon: MoreHorizontal, labelKey: "other" },
]

const engineOptions = [
  { value: "unity", labelKey: "unity" },
  { value: "javascript", labelKey: "javascript" },
]

const experienceOptions = [
  { value: "experienced", labelKey: "experienced" },
  { value: "no_experience", labelKey: "noExperience" },
]

const referralOptions = [
  { value: "xiaohongshu", labelKey: "xiaohongshu" },
  { value: "friend", labelKey: "friend" },
  { value: "class", labelKey: "class" },
]

type StepKey = "occupation" | "ai_purpose" | "engine_preference" | "experience_level" | "referral_source"

interface Step {
  key: StepKey
  options: Array<{ value: string; icon?: React.ComponentType<{ className?: string }>; labelKey: string }>
  titleKey: string
}

export function OnboardingContent() {
  const t = useTranslations("dashboard.profile")
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState(0)

  const [formData, setFormData] = useState({
    occupation: "",
    ai_purpose: "",
    engine_preference: "",
    experience_level: "",
    referral_source: "",
  })

  const steps: Step[] = [
    { key: "occupation", options: occupationOptions, titleKey: "occupationTitle" },
    { key: "ai_purpose", options: aiPurposeOptions, titleKey: "aiPurposeTitle" },
    { key: "engine_preference", options: engineOptions, titleKey: "engineTitle" },
    { key: "experience_level", options: experienceOptions, titleKey: "experienceTitle" },
    { key: "referral_source", options: referralOptions, titleKey: "referralTitle" },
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
      const responses = {
        occupation: formData.occupation || undefined,
        engine_preference: formData.engine_preference || undefined,
        ai_purpose: formData.ai_purpose ? [formData.ai_purpose] : undefined,
        referral_source: formData.referral_source || undefined,
        experience_years: formData.experience_level === "experienced" ? 5 : 0,
      }

      // Step 1: Submit survey
      const surveyRes = await fetch("/api/survey/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", responses }),
      })

      const surveyData = await surveyRes.json()
      if (!surveyData.success) {
        toast.error(surveyData.error || t("saveFailed"))
        return
      }

      // Step 2: Complete onboarding (upgrade to developer)
      const completeRes = await fetch("/api/onboarding/complete", {
        method: "POST",
      })

      const completeData = await completeRes.json()
      if (!completeData.success) {
        toast.error(completeData.error || "Failed to complete onboarding")
        return
      }

      toast.success(t("saveSuccess"))
      router.push("/?welcome=true")
      router.refresh()
    } catch (error) {
      console.error("Onboarding failed:", error)
      toast.error(t("saveFailed"))
    } finally {
      setLoading(false)
    }
  }

  const handleOptionSelect = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      [currentStep.key]: value,
    }))
  }

  return (
    <>
      <div className="text-center mb-4 md:mb-8">
        <h1 className="text-2xl md:text-4xl font-bold text-gray-900 mb-2 md:mb-4">{t("title")}</h1>
        <p className="text-sm md:text-lg text-gray-600">{t("description")}</p>
      </div>

      <div className="bg-white rounded-lg shadow-md p-4 md:p-8">
        {/* Progress indicator */}
        <div className="flex items-center justify-center space-x-2 py-4">
          {steps.map((_, i) => (
            <div
              key={i}
              className={cn(
                "w-2.5 h-2.5 rounded-full transition-colors",
                i === step
                  ? "bg-blue-600"
                  : i < step
                    ? "bg-blue-300"
                    : "bg-gray-200"
              )}
            />
          ))}
        </div>

        {/* Current question */}
        <div className="py-6">
          <h3 className="text-lg font-medium mb-4">{t(currentStep.titleKey)}</h3>

          <RadioGroup
            value={formData[currentStep.key]}
            onValueChange={handleOptionSelect}
            className="space-y-2 md:space-y-3"
          >
            {currentStep.options.map((option) => {
              const Icon = option.icon
              const isSelected = formData[currentStep.key] === option.value
              return (
                <Card
                  key={option.value}
                  className={cn(
                    "cursor-pointer transition-all hover:border-blue-300",
                    isSelected && "border-blue-500 bg-blue-50"
                  )}
                  onClick={() => handleOptionSelect(option.value)}
                >
                  <CardContent className="flex items-center space-x-3 p-3 md:p-4">
                    <RadioGroupItem value={option.value} id={option.value} className="shrink-0" />
                    {Icon && <Icon className="w-5 h-5 text-gray-600" />}
                    <Label htmlFor={option.value} className="cursor-pointer flex-1">
                      {t(`options.${option.labelKey}`)}
                    </Label>
                  </CardContent>
                </Card>
              )
            })}
          </RadioGroup>
        </div>

        {/* Navigation */}
        <div className="flex justify-between pt-4 border-t">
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
        </div>
      </div>
    </>
  )
}
