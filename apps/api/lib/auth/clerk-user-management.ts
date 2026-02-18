/**
 * Clerk 用户管理工具
 * 用于通过 Clerk Backend API 查找或创建用户
 */

import { createClerkClient } from '@clerk/backend'

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY!
})

export interface FindOrCreateUserResult {
  userId: string
  isNewUser: boolean
}

/**
 * 根据 identifier (email/phone) 查找或创建 Clerk 用户
 *
 * @param identifier 邮箱地址或手机号
 * @param type 'email' 或 'phone'
 * @returns Clerk userId 和是否是新创建的用户
 */
export async function findOrCreateUserByIdentifier(
  identifier: string,
  type: 'email' | 'phone'
): Promise<FindOrCreateUserResult> {
  console.log(`[CLERK_USER] Finding or creating user for ${type}: ${identifier}`)

  try {
    // 1. 尝试查找现有用户
    let existingUsers
    if (type === 'email') {
      existingUsers = await clerkClient.users.getUserList({
        emailAddress: [identifier]
      })
    } else {
      existingUsers = await clerkClient.users.getUserList({
        phoneNumber: [identifier]
      })
    }

    // 2. 如果找到用户,返回第一个
    if (existingUsers.data && existingUsers.data.length > 0) {
      const userId = existingUsers.data[0].id
      console.log(`[CLERK_USER] Found existing user: ${userId}`)
      return {
        userId,
        isNewUser: false
      }
    }

    // 3. 用户不存在,创建新用户
    console.log(`[CLERK_USER] No existing user found, creating new user`)

    let newUser
    if (type === 'email') {
      // 创建邮箱用户 (emailAddress 会自动标记为 verified)
      newUser = await clerkClient.users.createUser({
        emailAddress: [identifier]
      })
    } else {
      // 创建手机用户 (phoneNumber 会自动标记为 verified)
      newUser = await clerkClient.users.createUser({
        phoneNumber: [identifier]
      })
    }

    console.log(`[CLERK_USER] Created new user: ${newUser.id}`)
    return {
      userId: newUser.id,
      isNewUser: true
    }
  } catch (error) {
    console.error(`[CLERK_USER] Error finding or creating user:`, error)
    throw new Error(`Failed to find or create user: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * 获取用户信息
 *
 * @param userId Clerk userId
 * @returns 用户对象
 */
export async function getUser(userId: string) {
  try {
    const user = await clerkClient.users.getUser(userId)
    return user
  } catch (error) {
    console.error(`[CLERK_USER] Error getting user ${userId}:`, error)
    throw new Error(`Failed to get user: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}
