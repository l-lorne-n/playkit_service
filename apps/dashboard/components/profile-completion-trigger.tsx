"use client"

import { useState, useEffect } from "react"
import { DeveloperProfileDialog } from "./developer-profile-dialog"

export function ProfileCompletionTrigger() {
  const [showDialog, setShowDialog] = useState(false)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    // 检查是否需要填写问卷
    const checkSurveyStatus = async () => {
      try {
        const response = await fetch("/api/survey/status")
        const data = await response.json()

        if (data.success && data.status?.shouldShowSurvey) {
          // 延迟显示弹窗，提升用户体验
          setTimeout(() => setShowDialog(true), 1000)
        }
      } catch (error) {
        console.error("Failed to check survey status:", error)
      } finally {
        setChecked(true)
      }
    }

    checkSurveyStatus()
  }, [])

  if (!checked) return null

  return (
    <DeveloperProfileDialog
      open={showDialog}
      onOpenChange={setShowDialog}
    />
  )
}
