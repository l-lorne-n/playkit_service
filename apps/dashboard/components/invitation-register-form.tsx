"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { Badge } from "@playkit/ui/badge"
import { CheckCircle, AlertCircle, Loader2, Ticket, UserPlus, Mail, Phone } from "lucide-react"
import { toast } from "sonner"
import { getRoleIcon, getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import { compareRoles, getCurrentRoleFromUser } from "@/utils/role-helpers-client"
import type { Roles } from "@/types/globals"

interface InvitationRegisterFormProps {
  initialCode?: string
}

export function InvitationRegisterForm({ initialCode = "" }: InvitationRegisterFormProps) {
  const router = useRouter()
  const { user, isLoaded } = useUser()
  const [invitationCode, setInvitationCode] = useState(initialCode)
  const [isValidating, setIsValidating] = useState(false)
  const [codeValidation, setCodeValidation] = useState<{
    valid: boolean
    targetRole?: string
    contactType?: string
    requiresSpecificContact?: boolean
    error?: string
  } | null>(null)
  const [roleComparison, setRoleComparison] = useState<{
    currentRole: Roles
    targetRole: Roles
    canUpgrade: boolean
    message: string
  } | null>(null)

  // 如果有初始邀请码，自动验证
  useEffect(() => {
    if (initialCode) {
      validateInvitationCode(initialCode)
    }
  }, [initialCode])

  // 防抖验证函数
  const debouncedValidateInvitationCode = useCallback(
    (() => {
      let timeoutId: NodeJS.Timeout
      
      const cleanup = () => clearTimeout(timeoutId)
      
      const validate = (code: string) => {
        clearTimeout(timeoutId)
        if (!code.trim()) {
          setCodeValidation(null)
          setIsValidating(false)
          return
        }
        
        setIsValidating(true)
        timeoutId = setTimeout(() => {
          validateInvitationCode(code)
        }, 500) // 500ms 防抖延迟
      }
      
      // 返回验证函数和清理函数
      validate.cleanup = cleanup
      return validate
    })(),
    []
  )

  // 组件卸载时清理定时器
  useEffect(() => {
    return () => {
      if (debouncedValidateInvitationCode.cleanup) {
        debouncedValidateInvitationCode.cleanup()
      }
    }
  }, [])

  // 从URL中提取邀请码的函数
  const extractCodeFromUrl = (input: string): string => {
    const trimmedInput = input.trim()
    
    // 如果输入为空，直接返回
    if (!trimmedInput) return trimmedInput
    
    try {
      // 检查是否是完整的URL（包含协议）
      if (trimmedInput.includes('://')) {
        const url = new URL(trimmedInput)
        const codeParam = url.searchParams.get('code')
        if (codeParam) {
          return codeParam.trim()
        }
      }
      
      // 检查是否是相对URL或查询字符串格式
      // 支持格式: ?code=XXX, &code=XXX, code=XXX
      const codeMatch = trimmedInput.match(/(?:^|[?&])code=([^&\s#]+)/i)
      if (codeMatch) {
        return decodeURIComponent(codeMatch[1]).trim()
      }
      
      // 检查是否是路径格式: /path?code=XXX
      if (trimmedInput.includes('?code=')) {
        const urlParts = trimmedInput.split('?code=')
        if (urlParts.length > 1) {
          // 提取code参数，去除后续的其他参数
          const codeValue = urlParts[1].split('&')[0].split('#')[0]
          return decodeURIComponent(codeValue).trim()
        }
      }
      
      // 如果不是URL格式，直接返回输入内容（假设是纯邀请码）
      return trimmedInput
    } catch (error) {
      console.warn('Failed to parse URL for invitation code:', error)
      // URL解析失败，返回原始输入
      return trimmedInput
    }
  }

  // 处理输入变化，支持URL提取
  const handleInputChange = (value: string) => {
    const trimmedValue = value.trim()
    const extractedCode = extractCodeFromUrl(trimmedValue)
    
    setInvitationCode(extractedCode)
    
    // 如果提取出的邀请码与输入不同且有效，给用户提示
    if (extractedCode !== trimmedValue && extractedCode.length > 0 && trimmedValue.includes('code=')) {
      toast.success(`已从链接中提取邀请码: ${extractedCode}`)
    }
  }

  // 自动验证邀请码（当用户输入时）
  useEffect(() => {
    if (invitationCode !== initialCode) { // 避免重复验证初始码
      debouncedValidateInvitationCode(invitationCode)
    }
  }, [invitationCode, initialCode, debouncedValidateInvitationCode])

  // 验证邀请码
  const validateInvitationCode = async (code: string) => {
    if (!code.trim()) {
      setCodeValidation(null)
      return
    }

    setIsValidating(true)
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
        setCodeValidation({
          valid: true,
          targetRole: data.targetRole,
          contactType: data.contactType,
          requiresSpecificContact: data.requiresSpecificContact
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

          if (comparison.shouldUpgrade) {
            // 根据联系方式类型给出不同的提示
            if (data.requiresSpecificContact && data.contactType) {
              const contactMethod = data.contactType === 'email' ? '邮箱' : '手机号'
              toast.success(`邀请码有效！此邀请码需要使用指定的${contactMethod}`)
            } else {
              toast.success(`邀请码有效！将从 ${currentRole} 升级到 ${data.targetRole}`)
            }
          } else {
            toast.info(`邀请码有效，但您已经拥有 ${currentRole} 权限或更高权限`)
          }
        } else {
          // 根据联系方式类型给出不同的提示
          if (data.requiresSpecificContact && data.contactType) {
            const contactMethod = data.contactType === 'email' ? '邮箱' : '手机号'
            toast.success(`邀请码有效！此邀请码需要使用指定的${contactMethod}注册`)
          } else {
            toast.success(`邀请码有效！将获得 ${data.targetRole} 角色权限`)
          }
        }
      } else {
        setCodeValidation({
          valid: false,
          error: data.error || "邀请码无效"
        })
        toast.error(data.error || "邀请码无效")
      }
    } catch (error) {
      console.error("验证邀请码失败:", error)
      setCodeValidation({
        valid: false,
        error: "验证邀请码时发生错误"
      })
      toast.error("验证邀请码时发生错误")
    } finally {
      setIsValidating(false)
    }
  }

  const [isApplyingInvitation, setIsApplyingInvitation] = useState(false)
  const [applicationSuccess, setApplicationSuccess] = useState(false)

  const handleUseInvitationCode = async () => {
    if (!codeValidation?.valid || !user) return

    setIsApplyingInvitation(true)
    try {
      // 调用后端API来使用邀请码
      const response = await fetch('/api/invitation-codes/use', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: invitationCode.trim()
        })
      })

      if (response.ok) {
        const data = await response.json()

        if (data.noRoleChange) {
          toast.success(`邀请码已使用，您已经拥有 ${data.currentRole} 权限或更高权限`)
        } else {
          toast.success(`邀请码已成功应用！您现在是 ${data.assignedRole}`)
        }

        setApplicationSuccess(true)

        // 重新加载用户数据以获取最新的权限
        await user.reload()
      } else {
        const errorData = await response.json()
        throw new Error(errorData.error || '使用邀请码失败')
      }
    } catch (error) {
      console.error("应用邀请码失败:", error)
      toast.error(error instanceof Error ? error.message : "应用邀请码失败，请稍后重试")
    } finally {
      setIsApplyingInvitation(false)
    }
  }

  const handleRegisterWithInvitation = () => {
    if (codeValidation?.valid && !user) {
      // 用户未登录，跳转到注册页面
      const signUpUrl = `/sign-up?invitation_code=${encodeURIComponent(invitationCode.trim())}`
      router.push(signUpUrl)
    }
  }

  const handleSignInWithInvitation = () => {
    if (codeValidation?.valid && !user) {
      // 用户未登录，跳转到登录页面
      const signInUrl = `/sign-in?invitation_code=${encodeURIComponent(invitationCode.trim())}`
      router.push(signInUrl)
    }
  }

  // 如果应用成功，显示成功状态
  if (applicationSuccess) {
    return (
      <div className="space-y-6">
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="text-center">
            <CheckCircle className="mx-auto h-16 w-16 text-green-500 mb-4" />
            <CardTitle className="text-green-800">邀请码应用成功！</CardTitle>
            <CardDescription className="text-green-700">
              <div className="flex items-center justify-center space-x-2">
                <span>您现在拥有</span>
                <Badge className={getRoleColor(codeValidation?.targetRole || "player")}>
                  {getRoleIcon(codeValidation?.targetRole || "player")}
                  <span className="ml-1">{getRoleLabel(codeValidation?.targetRole || "player")}</span>
                </Badge>
                <span>权限，可以开始使用开发者功能了。</span>
              </div>
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <Button 
              onClick={() => router.push('/dashboard')}
              className="bg-green-600 hover:bg-green-700 text-white"
              size="lg"
            >
              前往控制台
            </Button>
            <Button 
              onClick={() => router.push('/')}
              variant="outline"
            >
              返回首页
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 邀请码输入卡片 */}
      <Card>
        <CardHeader>
          <div className="flex items-center space-x-2">
            <Ticket className="h-5 w-5 text-blue-500" />
            <CardTitle>验证邀请码</CardTitle>
          </div>
          <CardDescription>
            请输入邀请码或粘贴完整的邀请链接，系统将自动提取并验证
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="invitationCode">邀请码</Label>
            <div className="relative">
              <Input
                id="invitationCode"
                value={invitationCode}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="输入邀请码或粘贴邀请链接"
                className="font-mono pr-10"
              />
              {isValidating && (
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                </div>
              )}
            </div>
          </div>

          {/* 验证结果显示 */}
          {codeValidation && (
            <Alert className={codeValidation.valid ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}>
              {codeValidation.valid ? (
                <CheckCircle className="h-4 w-4 text-green-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600" />
              )}
              <AlertDescription className={codeValidation.valid ? "text-green-800" : "text-red-800"}>
                {codeValidation.valid ? (
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <span>邀请码有效！您将获得</span>
                      <Badge className={getRoleColor(codeValidation.targetRole || "player")}>
                        {getRoleIcon(codeValidation.targetRole || "player")}
                        <span className="ml-1">{getRoleLabel(codeValidation.targetRole || "player")}</span>
                      </Badge>
                      <span>权限</span>
                    </div>
                    {codeValidation.requiresSpecificContact && codeValidation.contactType && (
                      <div className="flex items-center space-x-2 p-2 rounded">
                        {codeValidation.contactType === 'email' ? (
                          <Mail className="h-4 w-4" />
                        ) : (
                          <Phone className="h-4 w-4" />
                        )}
                        <span className="text-sm">
                          此邀请码需要使用指定的{codeValidation.contactType === 'email' ? '邮箱' : '手机号'}进行注册
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  `${codeValidation.error}`
                )}
              </AlertDescription>
            </Alert>
          )}

          {/* 角色比较结果显示（仅当用户已登录时） */}
          {user && roleComparison && codeValidation?.valid && (
            <Alert className={roleComparison.canUpgrade ? "border-blue-200 bg-blue-50" : "border-yellow-200 bg-yellow-50"}>
              {roleComparison.canUpgrade ? (
                <CheckCircle className="h-4 w-4 text-blue-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-yellow-600" />
              )}
              <AlertDescription className={roleComparison.canUpgrade ? "text-blue-800" : "text-yellow-800"}>
                {roleComparison.message}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 注册选项卡片 */}
      {codeValidation?.valid && (
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2">
              <UserPlus className="h-5 w-5 text-green-500" />
              <CardTitle>{user ? "应用邀请码" : "选择注册方式"}</CardTitle>
            </div>
            <CardDescription>
              {user
                ? "邀请码已验证有效，点击下方按钮应用到您的账户"
                : codeValidation.requiresSpecificContact && codeValidation.contactType
                  ? `邀请码已验证有效，请使用指定的${codeValidation.contactType === 'email' ? '邮箱' : '手机号'}注册或登录`
                  : "邀请码已验证有效，请选择您的注册方式"
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {user ? (
              // 用户已登录，根据角色比较结果显示不同的选项
              roleComparison?.canUpgrade ? (
                <Button
                  onClick={handleUseInvitationCode}
                  disabled={isApplyingInvitation}
                  className="w-full h-auto p-6 flex flex-col space-y-2 bg-blue-600 hover:bg-blue-700 text-white"
                  size="lg"
                >
                  {isApplyingInvitation ? (
                    <Loader2 className="h-8 w-8 text-white animate-spin" />
                  ) : (
                    <CheckCircle className="h-8 w-8 text-white" />
                  )}
                  <span className="font-semibold">
                    {isApplyingInvitation ? "处理中..." : "升级权限"}
                  </span>
                  <div className="flex items-center justify-center space-x-2 text-sm text-blue-100">
                    <span>从 {roleComparison.currentRole} 升级到</span>
                    <Badge className="bg-white/20 text-white border-white/30">
                      {getRoleIcon(codeValidation.targetRole || "player")}
                      <span className="ml-1">{getRoleLabel(codeValidation.targetRole || "player")}</span>
                    </Badge>
                  </div>
                </Button>
              ) : roleComparison ? (
                <div className="w-full h-auto p-6 flex flex-col space-y-2 bg-gray-100 border-2 border-gray-200 rounded-lg">
                  <AlertCircle className="h-8 w-8 text-gray-500 mx-auto" />
                  <span className="font-semibold text-gray-700 text-center">无需使用邀请码</span>
                  <div className="flex items-center justify-center space-x-2 text-sm text-gray-600">
                    <span>您已经拥有</span>
                    <Badge className="bg-gray-200 text-gray-700">
                      {getRoleIcon(roleComparison.currentRole)}
                      <span className="ml-1">{getRoleLabel(roleComparison.currentRole)}</span>
                    </Badge>
                    <span>权限或更高权限</span>
                  </div>
                </div>
              ) : (
                <Button
                  onClick={handleUseInvitationCode}
                  disabled={isApplyingInvitation}
                  className="w-full h-auto p-6 flex flex-col space-y-2 bg-blue-600 hover:bg-blue-700 text-white"
                  size="lg"
                >
                  {isApplyingInvitation ? (
                    <Loader2 className="h-8 w-8 text-white animate-spin" />
                  ) : (
                    <CheckCircle className="h-8 w-8 text-white" />
                  )}
                  <span className="font-semibold">
                    {isApplyingInvitation ? "处理中..." : "使用邀请码"}
                  </span>
                  <div className="flex items-center justify-center space-x-2 text-sm text-blue-100">
                    <span>为您的账户应用</span>
                    <Badge className="bg-white/20 text-white border-white/30">
                      {getRoleIcon(codeValidation.targetRole || "player")}
                      <span className="ml-1">{getRoleLabel(codeValidation.targetRole || "player")}</span>
                    </Badge>
                    <span>权限</span>
                  </div>
                </Button>
              )
            ) : (
              // 用户未登录，显示注册和登录选项
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button
                  onClick={handleRegisterWithInvitation}
                  className="h-auto p-6 flex flex-col space-y-2"
                  variant="outline"
                >
                  <UserPlus className="h-8 w-8 text-blue-500" />
                  <span className="font-semibold">新用户注册</span>
                  <div className="flex items-center justify-center space-x-2 text-sm text-gray-600">
                    <span>创建新账户并自动获得</span>
                    <Badge className={getRoleColor(codeValidation.targetRole || "player")}>
                      {getRoleIcon(codeValidation.targetRole || "player")}
                      <span className="ml-1">{getRoleLabel(codeValidation.targetRole || "player")}</span>
                    </Badge>
                    <span>权限</span>
                  </div>
                </Button>

                <Button
                  onClick={handleSignInWithInvitation}
                  className="h-auto p-6 flex flex-col space-y-2"
                  variant="outline"
                >
                  <CheckCircle className="h-8 w-8 text-green-500" />
                  <span className="font-semibold">已有账户登录</span>
                  <div className="flex items-center justify-center space-x-2 text-sm text-gray-600">
                    <span>使用现有账户登录并应用邀请码</span>
                  </div>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 帮助说明 不要重新启用这部分被注释的内容 */}
      {/* <Card>
        <CardContent className="pt-6">
          <div className="text-sm text-gray-600 space-y-2">
            <h4 className="font-semibold text-gray-900">关于邀请码：</h4>
            <ul className="space-y-1 ml-4">
              <li>• 邀请码由管理员创建，用于快速授予开发者权限</li>
              <li>• 使用有效邀请码注册后，您将立即获得相应权限，无需等待审核</li>
              <li>• 每个邀请码都有使用次数和有效期限制</li>
              <li>• 如果没有邀请码，您仍可以正常注册并候补内测资格</li>
            </ul>
          </div>
        </CardContent>
      </Card> */}
    </div>
  )
}