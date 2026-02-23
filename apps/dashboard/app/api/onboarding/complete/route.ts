import { type NextRequest, NextResponse } from "next/server"
import { auth, currentUser, clerkClient } from "@clerk/nextjs/server"
import { createDeveloperAccount, getDeveloperAccount, createAdminAction, getSurveyStatus } from "@/lib/database"
import { getCurrentRole } from "@/utils/roles"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const user = await currentUser()
    if (!user) {
      return NextResponse.json(
        { error: "Failed to get user info" },
        { status: 401 }
      )
    }

    // Check current role
    const currentRole = await getCurrentRole()
    if (currentRole !== "player") {
      return NextResponse.json(
        { error: `Already ${currentRole}, no upgrade needed`, currentRole },
        { status: 400 }
      )
    }

    // Verify survey is completed
    const surveyStatus = await getSurveyStatus(userId)
    if (!surveyStatus.isComplete) {
      return NextResponse.json(
        { error: "Please complete the onboarding survey first" },
        { status: 400 }
      )
    }

    // Upgrade user to developer
    try {
      const client = await clerkClient()
      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...user.publicMetadata,
          role: "developer",
        },
      })
      console.log(`[ONBOARDING] Successfully upgraded user ${userId} to developer`)
    } catch (error) {
      console.error(`[ONBOARDING] Failed to update user role:`, error)
      return NextResponse.json(
        { error: "Role upgrade failed" },
        { status: 500 }
      )
    }

    // Create developer account
    try {
      const existingAccount = await getDeveloperAccount(userId)
      if (!existingAccount) {
        const newAccount = await createDeveloperAccount(userId)
        console.log("[ONBOARDING] Created developer account:", newAccount.id)
      }
    } catch (error) {
      console.error("[ONBOARDING] Failed to create developer account:", error)
    }

    // Record admin action
    try {
      await createAdminAction(
        "system",
        "user_onboarding_completed",
        "user",
        userId,
        {
          user: {
            id: userId,
            email: user.emailAddresses[0]?.emailAddress,
            name: user.fullName || user.firstName || "Unknown",
          },
          oldRole: currentRole,
          newRole: "developer",
          source: "onboarding",
        }
      )
    } catch (error) {
      console.error("[ONBOARDING] Failed to record admin action:", error)
    }

    return NextResponse.json({
      success: true,
      message: "Welcome! You are now a developer.",
      role: "developer",
    })
  } catch (error) {
    console.error("[ONBOARDING] Error:", error)
    await captureApiError(error, "/api/onboarding/complete", "POST")
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
