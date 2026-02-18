"use client"

import { UserButton } from "@clerk/nextjs"
import { Button } from "@playkit/ui/button"

export function UserNav() {
  return (
    <div className="flex items-center gap-4">
      <UserButton afterSignOutUrl="/" />
    </div>
  )
}
