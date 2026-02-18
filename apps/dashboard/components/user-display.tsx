"use client"

import { useCallback } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui/avatar"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@playkit/ui/tooltip"
import { Skeleton } from "@playkit/ui/skeleton"
import { Mail, Phone } from "lucide-react"
import { useUserInfo } from "@/hooks/use-user-info"

interface UserDisplayProps {
  userId: string
  mode?: "default" | "compact" | "inline"
  showId?: boolean
  className?: string
}

export function UserDisplay({ userId, mode = "default", showId = true, className = "" }: UserDisplayProps) {
  const { userInfo, loading, error } = useUserInfo(userId)

  const getDisplayName = useCallback(() => {
    if (userId === "system") {
      return "系统自动化"
    }
    if (userInfo) {
      // 优先级：姓名 > 邮箱 > 手机号 > 用户ID
      if (userInfo.first_name && userInfo.last_name) {
        return `${userInfo.first_name} ${userInfo.last_name}`
      }
      if (userInfo.first_name) {
        return userInfo.first_name
      }
      if (userInfo.email) {
        return userInfo.email
      }
      if (userInfo.phone_number) {
        return userInfo.phone_number
      }
      return userInfo.id
    }
    return "未知用户"
  }, [userId, userInfo])

  const getFallback = useCallback(() => {
    if (userId === "system") {
      return "系统"
    }
    if (userInfo) {
      // 优先使用姓名首字母
      if (userInfo.first_name && userInfo.first_name.length > 0) {
        return userInfo.first_name[0].toUpperCase()
      }
      // 其次使用邮箱首���母
      if (userInfo.email && userInfo.email.length > 0) {
        return userInfo.email[0].toUpperCase()
      }
      // 最后使用手机号首字母
      if (userInfo.phone_number && userInfo.phone_number.length > 0) {
        return userInfo.phone_number[0]
      }
    }
    return "?"
  }, [userId, userInfo])

  const getContactInfo = useCallback(() => {
    if (!userInfo) return null

    const contacts = []
    if (userInfo.email) {
      contacts.push({ type: "email", value: userInfo.email, icon: Mail })
    }
    if (userInfo.phone_number) {
      contacts.push({ type: "phone", value: userInfo.phone_number, icon: Phone })
    }
    return contacts
  }, [userInfo])

  if (loading) {
    if (mode === "inline") {
      return <Skeleton className={`h-4 w-24 inline-block ${className}`} />
    }
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        <Skeleton className="h-8 w-8 rounded-full" />
        <div className="space-y-1">
          <Skeleton className="h-4 w-32" />
          {showId && <Skeleton className="h-3 w-48" />}
        </div>
      </div>
    )
  }

  if (error || (!userInfo && userId !== "system")) {
    return (
      <div className={`flex items-center space-x-2 text-muted-foreground ${className}`}>
        <Avatar className="h-8 w-8">
          <AvatarFallback>?</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span>未知用户</span>
          {showId && <span className="text-xs">{userId}</span>}
        </div>
      </div>
    )
  }

  const displayName = getDisplayName()
  const fallback = getFallback()
  const contacts = getContactInfo()

  if (mode === "compact") {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={`flex items-center space-x-2 cursor-pointer ${className}`}>
              <Avatar className="h-6 w-6">
                <AvatarImage src={userInfo?.image_url || "/placeholder-user.jpg"} alt={displayName} />
                <AvatarFallback>{fallback}</AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium">{displayName}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <div className="space-y-1">
              <p className="font-medium">{displayName}</p>
              {contacts?.map((contact, index) => (
                <div key={index} className="flex items-center space-x-1 text-xs text-muted-foreground">
                  <contact.icon className="h-3 w-3" />
                  <span>{contact.value}</span>
                </div>
              ))}
              {showId && <p className="text-xs text-muted-foreground">ID: {userId}</p>}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  if (mode === "inline") {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={`cursor-pointer underline decoration-dotted underline-offset-2 ${className}`}>
              {displayName}
              {showId && userId && <span className="ml-1 text-xs text-gray-500">({userId})</span>}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <div className="space-y-1">
              <p className="font-medium">{displayName}</p>
              {contacts?.map((contact, index) => (
                <div key={index} className="flex items-center space-x-1 text-xs text-muted-foreground">
                  <contact.icon className="h-3 w-3" />
                  <span>{contact.value}</span>
                </div>
              ))}
              {showId && <p className="text-xs text-muted-foreground">ID: {userId}</p>}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <Avatar className="h-8 w-8">
        <AvatarImage src={userInfo?.image_url || "/placeholder-user.jpg"} alt={displayName} />
        <AvatarFallback>{fallback}</AvatarFallback>
      </Avatar>
      <div className="flex flex-col">
        <span className="font-medium">{displayName}</span>
        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
          {contacts?.map((contact, index) => (
            <div key={index} className="flex items-center space-x-1">
              <contact.icon className="h-3 w-3" />
              <span>{contact.value}</span>
            </div>
          ))}
        </div>
        {showId && <span className="text-xs text-muted-foreground">{userId}</span>}
      </div>
    </div>
  )
}
