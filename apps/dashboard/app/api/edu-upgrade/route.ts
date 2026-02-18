import { auth, clerkClient } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { createDeveloperAccount, getDeveloperAccount, createAdminAction } from "@/lib/database"
import { captureApiError } from "@playkit/common/sentry"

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

export async function POST(request: Request) {
  try {
    // Get authenticated user
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get request body
    const body = await request.json()
    const { schoolName } = body

    if (!schoolName || typeof schoolName !== "string" || schoolName.trim() === "") {
      return NextResponse.json({ error: "School name is required" }, { status: 400 })
    }

    // Get user from Clerk
    const client = await clerkClient()
    const user = await client.users.getUser(userId)

    // Check if user has educational email
    const hasEduEmail = user.emailAddresses.some(
      (emailAddr) =>
        emailAddr.verification?.status === "verified" &&
        isEducationalEmail(emailAddr.emailAddress)
    )

    if (!hasEduEmail) {
      return NextResponse.json(
        { error: "No verified educational email found" },
        { status: 400 }
      )
    }

    // Check current role
    const currentRole = user.publicMetadata?.role as string | undefined
    if (currentRole && currentRole !== "player") {
      return NextResponse.json(
        { error: "User already has developer access or higher" },
        { status: 400 }
      )
    }

    // Update user metadata
    await client.users.updateUser(userId, {
      privateMetadata: {
        ...user.privateMetadata,
        is_edu: true,
        school_name: schoolName.trim(),
      },
      publicMetadata: {
        ...user.publicMetadata,
        role: "developer",
      },
    })

    // Create developer account if it doesn't exist
    const existingAccount = await getDeveloperAccount(userId)
    if (!existingAccount) {
      await createDeveloperAccount(userId)
    }

    // Log the action
    const userName = user.firstName && user.lastName
      ? `${user.firstName} ${user.lastName}`
      : user.username || user.id

    await createAdminAction(
      "system",
      "upgrade_role",
      "user",
      userId,
      {
        user: {
          id: userId,
          email: user.emailAddresses.find(e => e.id === user.primaryEmailAddressId)?.emailAddress || "",
          name: userName,
        },
        from: currentRole || "player",
        to: "developer",
        source: "educational_email_manual",
        school_name: schoolName.trim(),
      }
    )

    return NextResponse.json({
      success: true,
      message: "Successfully upgraded to developer",
    })
  } catch (error) {
    console.error("Error in edu-upgrade:", error)
    await captureApiError(error, "/api/edu-upgrade", "POST")
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
