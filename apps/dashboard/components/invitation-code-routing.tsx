"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@playkit/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Ticket, FileText, ArrowRight, Sparkles, GraduationCap, Zap } from "lucide-react"
import { DeveloperApplicationForm } from "@/components/developer-application-form"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui/alert-dialog"

interface InvitationCodeRoutingProps {
  requireInvitationCode?: boolean
}

export function InvitationCodeRouting({ requireInvitationCode = true }: InvitationCodeRoutingProps) {
  const [showApplicationForm, setShowApplicationForm] = useState(false)
  const [showEduEmailDialog, setShowEduEmailDialog] = useState(false)
  const router = useRouter()

  const handleInvitationCodeRoute = () => {
    router.push("/invitationRegister")
  }

  const handleApplicationRoute = () => {
    setShowApplicationForm(true)
  }

  const handleEduEmailRoute = () => {
    setShowEduEmailDialog(true)
  }

  const handleGoToSignUp = () => {
    router.push("/sign-up")
  }

  const handleCloseDialog = () => {
    setShowEduEmailDialog(false)
  }

  if (showApplicationForm) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-md p-8">
          <DeveloperApplicationForm autoUpgradeMode={!requireInvitationCode} />
        </div>
      </div>
    )
  }

  // 自动升级模式：只显示一个"成为开发者"选项
  if (!requireInvitationCode) {
    return (
      <div className="space-y-6">
        {/* 唯一的升级选项 */}
        <div className="flex justify-center">
          <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-2 hover:border-green-200 max-w-md w-full">
            <CardHeader className="text-center pb-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Zap className="h-8 w-8 text-green-600" />
              </div>
              <CardTitle className="text-xl font-semibold text-gray-900">成为开发者</CardTitle>
              <CardDescription className="text-gray-600">
                填写简单的调查表单，立即获得开发者权限
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center pb-6">
              <Button
                onClick={handleApplicationRoute}
                className="w-full bg-green-600 hover:bg-green-700 text-white"
                size="lg"
              >
                <Zap className="mr-2 h-4 w-4" />
                立即申请
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* 帮助说明 */}
        <Card className="bg-gray-50 border-gray-200">
          <CardContent className="pt-6">
            <div className="text-sm text-gray-600 space-y-3">
              <h4 className="font-semibold text-gray-900 mb-3">获得开发者权限后您可以：</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p>• 快速开始AI游戏的开发</p>
                  <p>• 访问我们提供的模型</p>
                  <p>• 使用我们的开发SDK</p>
                </div>
                <div className="space-y-2">
                  <p>• 管理成本和开销</p>
                  <p>• 获得我们的资助</p>
                  <p>• 获得技术支持</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // 需要邀请码模式：显示三个选项
  return (
    <div className="space-y-6">
      {/* 选择卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 有邀请码选项 */}
        <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-2 hover:border-blue-200">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Ticket className="h-8 w-8 text-blue-600" />
            </div>
            <CardTitle className="text-xl font-semibold text-gray-900">我有邀请码</CardTitle>
            <CardDescription className="text-gray-600">
              使用邀请码可以立即获得开发者权限，无需等待审核
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center pb-6">
            <Button 
              onClick={handleInvitationCodeRoute}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white"
              size="lg"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              使用邀请码
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        {/* 申请选项 */}
        <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-2 hover:border-green-200">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="h-8 w-8 text-green-600" />
            </div>
            <CardTitle className="text-xl font-semibold text-gray-900">注册资格候补</CardTitle>
            <CardDescription className="text-gray-600">
              填写内测表单，我们会在1-3个工作日内回复您
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center pb-6">
            <Button
              onClick={handleApplicationRoute}
              className="w-full bg-green-600 hover:bg-green-700 text-white"
              size="lg"
            >
              <FileText className="mr-2 h-4 w-4" />
              注册内测资格
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        {/* 教育邮箱选项 */}
        <Card className="cursor-pointer hover:shadow-lg transition-shadow duration-200 border-2 hover:border-purple-200">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <GraduationCap className="h-8 w-8 text-purple-600" />
            </div>
            <CardTitle className="text-xl font-semibold text-gray-900">教育邮箱快速通道</CardTitle>
            <CardDescription className="text-gray-600">
              添加并验证教育邮箱，填写学校信息后获得开发者权限
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center pb-6">
            <Button
              onClick={handleEduEmailRoute}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white"
              size="lg"
            >
              <GraduationCap className="mr-2 h-4 w-4" />
              了解详情
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* 帮助说明 */}
      <Card className="bg-gray-50 border-gray-200">
        <CardContent className="pt-6">
          <div className="text-sm text-gray-600 space-y-3">
            <h4 className="font-semibold text-gray-900 mb-3">获得开发者权限后您可以：</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p>• 快速开始AI游戏的开发</p>
                <p>• 访问我们提供的模型</p>
                <p>• 使用我们的开发SDK</p>
              </div>
              <div className="space-y-2">
                <p>• 管理成本和开销</p>
                <p>• 获得我们的资助</p>
                <p>• 获得技术支持</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 教育邮箱说明对话框 */}
      <AlertDialog open={showEduEmailDialog} onOpenChange={setShowEduEmailDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-purple-600" />
              教育邮箱快速通道
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-4 pt-4">
              <div className="text-base text-gray-700">
                <p className="font-semibold mb-3">如何使用教育邮箱获取开发者权限：</p>
                <ol className="list-decimal list-inside space-y-2 ml-2">
                  <li>点击右上角的头像按钮</li>
                  <li>选择"管理账户" (Manage account)</li>
                  <li>在邮箱设置中添加您的教育邮箱</li>
                  <li>验证教育邮箱后，页面会自动弹出学校信息填写表单</li>
                  <li>填写您的学校名称并提交，即可获得开发者权限</li>
                </ol>
                <p className="mt-4 text-sm text-purple-700 bg-purple-50 p-3 rounded-md border border-purple-200">
                  <strong>重要提示：</strong>邮箱需要经过验证后才能提交学校信息
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={handleCloseDialog}
              className="bg-purple-600 hover:bg-purple-700"
            >
              我知道了
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}