"use client"

import { useState, useEffect, useCallback } from "react"

interface UserInfo {
  id: string
  email: string | null
  first_name: string | null
  last_name: string | null
  image_url: string | null
  phone_number: string | null
}

interface UseUserInfoResult {
  userInfo: UserInfo | null
  loading: boolean
  error: any
}

export function useUserInfo(userId: string): UseUserInfoResult {
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<any>(null)

  const fetchUserInfo = useCallback(async () => {
    if (!userId) {
      setUserInfo(null)
      setLoading(false)
      setError(new Error("User ID is null or undefined"))
      return
    }

    // Handle "system" user ID locally without API call
    if (userId === "system") {
      setUserInfo({
        id: "system",
        email: "system@example.com" as string | null,
        first_name: "系统",
        last_name: "自动化",
        image_url: "/placeholder-user.jpg",
        phone_number: null,
      })
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/users/${userId}`)
      if (response.ok) {
        const data = await response.json()
        setUserInfo(data.user) // Expecting data.user based on API route
      } else {
        const errorData = await response.json()
        setError(errorData.error || "Failed to fetch user info")
        setUserInfo(null)
      }
    } catch (err) {
      setError(err)
      setUserInfo(null)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchUserInfo()
  }, [fetchUserInfo])

  return { userInfo, loading, error }
}
