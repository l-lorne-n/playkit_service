"use client"

import { UserButton } from "@clerk/nextjs"
import { ErrorBoundary } from "@playkit/ui/error-boundary"

// The developer/player entry buttons (role-aware) live in <AccessButtons />.
// UserNav is just the Clerk account avatar now.
export function UserNav() {
  return (
    <ErrorBoundary name="UserNav">
      <div className="flex items-center space-x-3">
        <UserButton
          appearance={{
            elements: {
              avatarBox: "h-8 w-8",
            },
          }}
        />
      </div>
    </ErrorBoundary>
  )
}
