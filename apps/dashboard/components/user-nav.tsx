"use client"

import { UserButton, useAuth } from "@clerk/nextjs"
import { useTranslations } from "next-intl"
import { Wallet, Building2, Globe } from "lucide-react"
import { ErrorBoundary } from "@playkit/ui"
import { AccountPreferences } from "@/components/account-preferences"

interface UserNavProps {
  /** Show the user's name next to the avatar (sidebar footer row). */
  showName?: boolean
}

/**
 * Clerk avatar + customized account menu.
 *
 * - `<UserButton.MenuItems>` adds quick links to 我的钱包 and (org admins only)
 *   组织设置 to the dropdown that opens on avatar click. 账户设置 stays as
 *   Clerk's default "管理账户" action, which opens the hosted account modal.
 * - `<UserButton.UserProfilePage>` injects an app-level 偏好设置 tab (interface
 *   language) into that hosted modal — leveraging Clerk's customizable widget
 *   instead of a separate `/settings` route.
 *
 * Used in two places: the desktop sidebar footer (`showName`) and the mobile
 * header. The menu customization applies to both.
 */
export function UserNav({ showName = false }: UserNavProps) {
  const t = useTranslations("dashboard.shell")
  const { orgRole } = useAuth()
  const isOrgAdmin = orgRole === "org:admin"

  return (
    <ErrorBoundary name="UserNav">
      <UserButton
        showName={showName}
        // After sign-out the user is unauthenticated; landing back on a gated
        // dashboard route would just bounce through the authenticator. Send
        // them to the homepage hub instead.
        afterSignOutUrl={
          process.env.NEXT_PUBLIC_HOMEPAGE_URL || "https://playkit.ai"
        }
        appearance={{
          elements: {
            rootBox: showName ? "w-full" : undefined,
            userButtonTrigger: showName
              ? "w-full justify-start gap-2 rounded-md px-1.5 py-1 hover:bg-accent"
              : undefined,
            userButtonBox: showName ? "flex-row-reverse justify-end gap-2" : undefined,
            avatarBox: "h-8 w-8",
            userButtonOuterIdentifier: "text-sm font-medium text-foreground",
          },
        }}
      >
        <UserButton.MenuItems>
          <UserButton.Link
            label={t("sidebar.account.wallet")}
            labelIcon={<Wallet className="h-4 w-4" />}
            href="/wallet"
          />
          {isOrgAdmin && (
            <UserButton.Link
              label={t("sidebar.account.org")}
              labelIcon={<Building2 className="h-4 w-4" />}
              href="/org"
            />
          )}
        </UserButton.MenuItems>
        <UserButton.UserProfilePage
          label={t("sidebar.account.settings")}
          labelIcon={<Globe className="h-4 w-4" />}
          url="preferences"
        >
          <AccountPreferences />
        </UserButton.UserProfilePage>
      </UserButton>
    </ErrorBoundary>
  )
}
