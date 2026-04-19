"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { StepIndicator } from "./step-indicator"
import { WelcomeIntro } from "./welcome-intro"
import { ApplicationForm } from "./application-form"
import { PendingCard } from "./pending-card"
import { RejectedCard } from "./rejected-card"
import type { OnboardingSnapshot, OnboardingStep } from "../_types"

type OnboardingFlowProps = {
  snapshot: OnboardingSnapshot
}

type ClientStage = OnboardingStep | "rejected"

export function OnboardingFlow({ snapshot }: OnboardingFlowProps) {
  const t = useTranslations("dashboard.onboarding")

  // Initial stage derived from server state.
  const initialStage = useMemo<ClientStage>(() => {
    if (snapshot.status === "pending") return "pending"
    if (snapshot.status === "rejected") return "rejected"
    return "welcome"
  }, [snapshot.status])

  const [stage, setStage] = useState<ClientStage>(initialStage)

  // Step indicator always shows pipeline position. Rejected displays as
  // "application" (user is being asked to re-apply).
  const indicatorStep: OnboardingStep =
    stage === "rejected" ? "application" : stage

  return (
    <div className="space-y-6">
      <div className="space-y-3 text-center">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          {t("heading")}
        </h1>
        <p className="mx-auto max-w-2xl text-base text-muted-foreground">
          {t("subheading")}
        </p>
      </div>

      <StepIndicator current={indicatorStep} />

      <div className="mx-auto max-w-2xl">
        {stage === "welcome" ? (
          <WelcomeIntro onStart={() => setStage("application")} />
        ) : null}
        {stage === "application" ? (
          <ApplicationForm onBack={() => setStage("welcome")} />
        ) : null}
        {stage === "pending" ? (
          <PendingCard
            submittedAt={snapshot.submittedAt}
            reviewEtaHours={snapshot.reviewEtaHours}
          />
        ) : null}
        {stage === "rejected" ? (
          <RejectedCard
            reason={snapshot.rejectionReason}
            onReapply={() => setStage("application")}
          />
        ) : null}
      </div>
    </div>
  )
}
