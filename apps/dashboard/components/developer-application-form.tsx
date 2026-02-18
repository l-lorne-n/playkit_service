"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { Textarea } from "@playkit/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { CheckCircle, AlertCircle, Loader2, Ticket } from "lucide-react"
import { useUser } from "@clerk/nextjs"
import { toast } from "sonner"
import { compareRoles, getCurrentRoleFromUser } from "@/utils/role-helpers-client"
import type { Roles } from "@/types/globals"

interface DeveloperApplicationFormProps {
  initialInvitationCode?: string
  autoUpgradeMode?: boolean
}

export function DeveloperApplicationForm({
  initialInvitationCode = "",
  autoUpgradeMode = false
}: DeveloperApplicationFormProps) {
  const { user } = useUser()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<"idle" | "success" | "error">("idle")
  const [errorMessage, setErrorMessage] = useState("")
  const [invitationCodeValid, setInvitationCodeValid] = useState<{
    valid: boolean
    targetRole?: string
  } | null>(null)
  const [roleComparison, setRoleComparison] = useState<{
    currentRole: Roles
    targetRole: Roles
    canUpgrade: boolean
    message: string
  } | null>(null)

  // 如果有初始邀请码，自动验证
  useEffect(() => {
    if (initialInvitationCode) {
      validateInvitationCode(initialInvitationCode)
    }
  }, [initialInvitationCode])

  // 验证邀请码
  const validateInvitationCode = async (code: string) => {
    if (!code.trim()) {
      setInvitationCodeValid(null)
      return
    }

    try {
      const response = await fetch("/api/invitation-codes/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ code: code.trim() })
      })

      const data = await response.json()
      
      if (response.ok && data.valid) {
        setInvitationCodeValid({
          valid: true,
          targetRole: data.targetRole
        })

        // 如果用户已登录，检查角色比较
        if (user) {
          const currentRole = getCurrentRoleFromUser(user)
          const comparison = compareRoles(currentRole, data.targetRole as Roles)

          setRoleComparison({
            currentRole,
            targetRole: data.targetRole as Roles,
            canUpgrade: comparison.shouldUpgrade,
            message: comparison.isSameOrLower
              ? `您已经拥有 ${currentRole} 权限，无需使用此邀请码`
              : `将从 ${currentRole} 升级到 ${data.targetRole}`
          })
        }
      } else {
        setInvitationCodeValid({
          valid: false
        })
      }
    } catch (error) {
      console.error("验证邀请码失败:", error)
      setInvitationCodeValid({
        valid: false
      })
    }
  }

  if (submitStatus === "success") {
    return (
      <Card>
        <CardHeader className="text-center">
          <CheckCircle className="mx-auto h-16 w-16 text-green-500 mb-4" />
          <CardTitle>已提交！</CardTitle>
          <CardDescription>
            {autoUpgradeMode
              ? "恭喜！您已成功升级为开发者，即将跳转到控制台..."
              : (invitationCodeValid?.valid
                ? (roleComparison?.canUpgrade
                  ? `邀请码已验证，您将从 ${roleComparison.currentRole} 升级到 ${invitationCodeValid.targetRole} 权限。请等待系统处理。`
                  : `邀请码已验证，但您已经拥有 ${roleComparison?.currentRole} 权限或更高权限。`
                )
                : "感谢您对我们的兴趣。我们已收到您的信息，并将在1-3个工作日内回复您。"
              )
            }
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <Button onClick={() => window.location.href = "/dashboard"}>立刻去控制台</Button>
        </CardContent>
      </Card>
    )
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSubmitStatus("idle")
    setErrorMessage("")

    const formData = new FormData(e.currentTarget)

    // 如果是自动升级模式，直接调用自动升级 API
    if (autoUpgradeMode) {
      try {
        const response = await fetch('/api/developer/auto-upgrade', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: formData.get('name'),
            email: formData.get('email'),
            experience: formData.get('experience')
          })
        })

        if (response.ok) {
          const data = await response.json()
          toast.success(data.message || "恭喜！您已成功升级为开发者")
          setSubmitStatus("success")

          // 重新加载用户数据以获取最新的权限
          await user?.reload()

          // 跳转到 dashboard 页面
          setTimeout(() => {
            window.location.href = "/dashboard"
          }, 2000)

          return
        } else {
          const errorData = await response.json()
          throw new Error(errorData.error || '升级失败')
        }
      } catch (error) {
        console.error("Failed to auto-upgrade:", error)
        toast.error(error instanceof Error ? error.message : "升级失败，请稍后重试")
        setSubmitStatus("error")
        setErrorMessage(error instanceof Error ? error.message : "升级失败，请稍后重试")
        setIsSubmitting(false)
        return
      }
    }

    // 如果有有效的邀请码且可以升级，使用邀请码API来应用权限
    if (invitationCodeValid?.valid && initialInvitationCode && roleComparison?.canUpgrade) {
      try {
        const response = await fetch('/api/invitation-codes/use', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            code: initialInvitationCode.trim()
          })
        })

        if (response.ok) {
          const data = await response.json()

          if (data.noRoleChange) {
            toast.success(`邀请码已使用，您已经拥有 ${data.currentRole} 权限或更高权限`)
          } else {
            toast.success(`邀请码已成功应用！您现在是 ${data.assignedRole}`)
          }

          setSubmitStatus("success")

          // 重新加载用户数据以获取最新的权限
          await user?.reload()

          // 强制刷新页面以获取最新的session claims
          // 这样可以确保权限检查使用最新的角色信息
          setTimeout(() => {
            window.location.href = "/dashboard"
          }, 2000) // 给用户时间看到成功提示

          return
        } else {
          const errorData = await response.json()
          throw new Error(errorData.error || '使用邀请码失败')
        }
      } catch (error) {
        console.error("Failed to use invitation code:", error)
        toast.error(error instanceof Error ? error.message : "使用邀请码失败，请稍后重试")
        setSubmitStatus("error")
        setErrorMessage(error instanceof Error ? error.message : "使用邀请码失败，请稍后重试")
        setIsSubmitting(false)
        return
      }
    }

    // 如果没有邀请码，按原来的流程提交申请
    // Add user information to form data
    formData.append("user_id", user?.id || "")
    formData.append("user_email", user?.emailAddresses[0]?.emailAddress || "")
    formData.append("invitation_code", initialInvitationCode || "")
    
    try {
      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        body: formData,
      })

      if (response.ok) {
        setSubmitStatus("success")
        // Show thank you section
      } else {
        const errorData = await response.json()
        throw new Error(errorData.message || "提交失败")
      }
    } catch (error: any) {
      console.error("Form submission error:", error)
      setSubmitStatus("error")
      setErrorMessage(error.message || "提交申请时出现错误，请稍后重试。")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{autoUpgradeMode ? "成为开发者" : "内测资格"}</CardTitle>
        <CardDescription>
          {autoUpgradeMode
            ? "请填写以下信息，提交后将立即获得开发者权限"
            : "请提供以下信息以候补内测资格"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <input type="hidden" name="access_key" value="f341c600-c288-4840-9066-c6c0f660e8a3" />
          <input type="hidden" name="subject" value="内测资格候补" />
          <input type="hidden" name="from_name" value="PlayKit.ai" />

          {/* 邀请码显示区域（仅当有邀请码时显示） */}
          {initialInvitationCode && (
            <Alert className={roleComparison?.canUpgrade ? "border-blue-200 bg-blue-50" : "border-yellow-200 bg-yellow-50"}>
              <Ticket className={`h-4 w-4 ${roleComparison?.canUpgrade ? "text-blue-600" : "text-yellow-600"}`} />
              <AlertDescription className={roleComparison?.canUpgrade ? "text-blue-800" : "text-yellow-800"}>
                <div className="space-y-2">
                  <p className="font-medium">使用邀请码: {initialInvitationCode}</p>
                  <p className="text-sm">
                    {roleComparison?.canUpgrade
                      ? `邀请码已验证，您将从 ${roleComparison.currentRole} 升级到 ${invitationCodeValid?.targetRole}，无需等待审核。`
                      : `邀请码已验证，但您已经拥有 ${roleComparison?.currentRole} 权限或更高权限。`
                    }
                  </p>
                  {!roleComparison?.canUpgrade && (
                    <p className="text-xs text-yellow-700">
                      您可以继续填写表单作为备用申请，但邀请码不会改变您的权限。
                    </p>
                  )}
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">姓名/网名 *</Label>
              <Input
                id="name"
                name="name"
                type="text"
                required
                defaultValue={user?.fullName || user?.firstName || ""}
                placeholder="请输入您的姓名"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">邮箱 *</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                defaultValue={user?.emailAddresses[0]?.emailAddress || ""}
                placeholder="请输入您的邮箱"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="experience">信息</Label>
            <Textarea id="experience" name="experience" rows={3} placeholder="您在何处听说我们的？您的项目是什么？" />
          </div>

          {submitStatus === "error" && (
            <Alert className="border-red-200 bg-red-50">
              <AlertCircle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-red-800">{errorMessage}</AlertDescription>
            </Alert>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {autoUpgradeMode ? "升级中..." : "提交中..."}
              </>
            ) : (
              autoUpgradeMode ? "立即成为开发者" : "提交表格"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
