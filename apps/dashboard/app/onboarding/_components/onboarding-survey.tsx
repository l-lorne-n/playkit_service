"use client"

import { useState } from "react"
import { useAuth, useUser } from "@clerk/nextjs"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  RadioGroup,
  RadioGroupItem,
  cn,
} from "@playkit/ui"
import type { SurveyResponsesV1 } from "@playkit/db"

type Occupation = NonNullable<SurveyResponsesV1["occupation"]>
type Engine = NonNullable<SurveyResponsesV1["engine_preference"]>

const OCCUPATIONS: Occupation[] = [
  "student",
  "indie_developer",
  "developer",
  "enterprise",
  "planner",
]

const ENGINES: Engine[] = ["unity", "godot", "unreal", "javascript"]

export function OnboardingSurvey() {
  const t = useTranslations("dashboard.onboarding")
  const { user } = useUser()
  const { getToken } = useAuth()

  const [occupation, setOccupation] = useState<Occupation | "">("")
  const [engine, setEngine] = useState<Engine | "">("")
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!occupation || !engine) {
      toast.error(t("validation"))
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          responses: { occupation, engine_preference: engine },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || t("error"))
      }

      toast.success(t("success"))

      // The role just changed in Clerk's backend, but the active session JWT
      // still carries `role: player`. Reload the user until the new role is
      // visible client-side (bounded), force a fresh token (skipCache) so the
      // next request's sessionClaims see `developer`, then hard-navigate so the
      // server re-reads the refreshed session cookie — a soft router.push would
      // re-gate on stale claims. If the cookie is still momentarily stale, the
      // dashboard bounces to /onboarding, which now shows the self-healing
      // "finishing" state rather than the survey again.
      for (let i = 0; i < 5; i++) {
        await user?.reload().catch(() => {})
        if (user?.publicMetadata?.role && user.publicMetadata.role !== "player") {
          break
        }
        await new Promise((r) => setTimeout(r, 600))
      }
      await getToken({ skipCache: true }).catch(() => null)
      window.location.assign("/")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("error"))
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-xl font-semibold">{t("title")}</CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-8">
          <fieldset className="space-y-3">
            <Label className="text-sm font-medium">{t("occupationLabel")}</Label>
            <RadioGroup
              value={occupation}
              onValueChange={(v) => setOccupation(v as Occupation)}
              className="grid gap-2"
            >
              {OCCUPATIONS.map((value) => (
                <OptionRow
                  key={value}
                  id={`occupation-${value}`}
                  value={value}
                  selected={occupation === value}
                  label={t(`occupation.${value}`)}
                />
              ))}
            </RadioGroup>
          </fieldset>

          <fieldset className="space-y-3">
            <Label className="text-sm font-medium">{t("engineLabel")}</Label>
            <RadioGroup
              value={engine}
              onValueChange={(v) => setEngine(v as Engine)}
              className="grid gap-2 sm:grid-cols-2"
            >
              {ENGINES.map((value) => (
                <OptionRow
                  key={value}
                  id={`engine-${value}`}
                  value={value}
                  selected={engine === value}
                  label={t(`engine.${value}`)}
                />
              ))}
            </RadioGroup>
          </fieldset>

          <Button
            className="w-full"
            disabled={submitting || !occupation || !engine}
            onClick={handleSubmit}
          >
            {submitting ? t("submitting") : t("submit")}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function OptionRow({
  id,
  value,
  label,
  selected,
}: {
  id: string
  value: string
  label: string
  selected: boolean
}) {
  return (
    <Label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-sm font-normal transition-colors",
        selected
          ? "border-primary bg-primary/5"
          : "border-input hover:bg-muted/50",
      )}
    >
      <RadioGroupItem id={id} value={value} />
      {label}
    </Label>
  )
}
