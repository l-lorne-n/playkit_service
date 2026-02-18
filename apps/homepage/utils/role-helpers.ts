import React from "react"
import { Crown, Shield, Wrench, Code, User } from "lucide-react"
import type { Roles } from "@/types/globals"

export interface RoleConfig {
  icon: typeof Shield
  color: string
  label: string
}

export const ROLE_CONFIGS: Record<Roles, RoleConfig> = {
  creator: {
    icon: Crown,
    color: "bg-sky-100 text-sky-800 border-sky-200",
    label: "创建者"
  },
  super_admin: {
    icon: Shield,
    color: "bg-red-100 text-red-800 border-red-200", 
    label: "超级管理员"
  },
  administrator: {
    icon: Shield,
    color: "bg-red-100 text-red-800 border-red-200",
    label: "管理员"
  },
  maintainer: {
    icon: Wrench,
    color: "bg-blue-100 text-blue-800 border-blue-200",
    label: "运营同学"
  },
  developer: {
    icon: Code,
    color: "bg-green-100 text-green-800 border-green-200",
    label: "开发者"
  },
  player: {
    icon: User,
    color: "bg-gray-100 text-gray-800 border-gray-200",
    label: "玩家"
  }
}

export function getRoleIcon(role: Roles | string, className: string = "w-4 h-4") {
  const normalizedRole = role as Roles
  const IconComponent = ROLE_CONFIGS[normalizedRole]?.icon || User
  return React.createElement(IconComponent, { className })
}

export function getRoleColor(role: Roles | string) {
  const normalizedRole = role as Roles
  return ROLE_CONFIGS[normalizedRole]?.color || "bg-gray-100 text-gray-800 border-gray-200"
}

export function getRoleLabel(role: Roles | string) {
  const normalizedRole = role as Roles
  return ROLE_CONFIGS[normalizedRole]?.label || "未知"
}

export function getRoleConfig(role: Roles | string): RoleConfig {
  const normalizedRole = role as Roles
  return ROLE_CONFIGS[normalizedRole] || ROLE_CONFIGS.player
}