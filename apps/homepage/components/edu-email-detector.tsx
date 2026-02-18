"use client"

import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { EduEmailUpgradeDialog } from "./edu-email-upgrade-dialog"

// Educational email pattern detection
function isEducationalEmail(email: string): boolean {
  if (!email) return false
  const emailLower = email.toLowerCase()
  const eduPatterns = [
    /\.edu$/,                    // .edu
    /\.edu\.[a-z]{2,}$/,        // .edu.cn, .edu.hk, .edu.tw, etc.
    /\.ac\.[a-z]{2,}$/,         // .ac.uk, .ac.jp, .ac.kr, etc.
    /\.edu\.[a-z]{2}\.[a-z]{2}$/, // .edu.au, etc.
  ]
  return eduPatterns.some(pattern => pattern.test(emailLower))
}

export function EduEmailDetector() {
  const { user } = useUser()
  const [showDialog, setShowDialog] = useState(false)
  const [eduEmail, setEduEmail] = useState<string | undefined>()
  const [hasChecked, setHasChecked] = useState(false)

  useEffect(() => {
    if (!user || hasChecked) return

    // Check if user is already a developer or higher
    const currentRole = user.publicMetadata?.role as string | undefined
    if (currentRole && currentRole !== "player") {
      setHasChecked(true)
      return
    }

    // Check if user has already submitted educational email info
    // Note: privateMetadata is not accessible on client-side, using publicMetadata instead
    const isEdu = user.publicMetadata?.is_edu as boolean | undefined
    if (isEdu) {
      setHasChecked(true)
      return
    }

    // Check if user has a verified educational email
    const verifiedEduEmail = user.emailAddresses.find(
      (emailAddr) =>
        emailAddr.verification?.status === "verified" &&
        isEducationalEmail(emailAddr.emailAddress)
    )

    if (verifiedEduEmail) {
      setEduEmail(verifiedEduEmail.emailAddress)
      setShowDialog(true)
    }

    setHasChecked(true)
  }, [user, hasChecked])

  if (!user || !showDialog) {
    return null
  }

  return (
    <EduEmailUpgradeDialog
      open={showDialog}
      onOpenChange={setShowDialog}
      userEmail={eduEmail}
    />
  )
}
