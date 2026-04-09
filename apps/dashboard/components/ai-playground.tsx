"use client"

import * as Sentry from "@sentry/nextjs"
import { useState, useRef, useEffect, useCallback } from "react"
import { extractErrorMessage } from "@/lib/api-error-utils"

// Helper to handle API errors with proper Sentry context
async function handleAPIError(
  response: Response,
  endpoint: string,
  fallbackMessage: string,
  extraContext: Record<string, unknown> = {}
): Promise<never> {
  let serverError: Record<string, unknown> = {}
  let responseText = ''

  try {
    responseText = await response.text()
    serverError = JSON.parse(responseText)
  } catch {
    // Response is not JSON
  }

  const errorMessage = extractErrorMessage(serverError, `${fallbackMessage}: ${response.status}`)

  // Extract trace_id for cross-referencing with server logs
  const traceId = (serverError.trace_id as string) ||
    ((serverError.error as Record<string, unknown>)?.trace_id as string)
  const errorCode = (serverError.code as string) ||
    ((serverError.error as Record<string, unknown>)?.code as string)

  // Capture to Sentry with full context
  Sentry.withScope((scope) => {
    scope.setTag('statusCode', response.status.toString())
    scope.setTag('endpoint', endpoint)
    if (errorCode) scope.setTag('errorCode', errorCode)
    if (traceId) scope.setTag('serverTraceId', traceId)

    scope.setContext('API Response', {
      statusCode: response.status,
      endpoint,
      errorCode,
      traceId,
      serverError,
      responseText: responseText.slice(0, 1000), // Limit size
    })

    scope.setContext('Request Context', extraContext)

    Sentry.captureMessage(`API Error: ${endpoint} returned ${response.status}`, 'error')
  })

  throw new Error(errorMessage)
}
import { useSearchParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Slider } from "@playkit/ui"
import { ScrollArea } from "@playkit/ui"
import { LoadingSpinner, InlineSpinner } from "@playkit/ui"
import { ModelIcon } from "@/components/shared/model-icon"
import { toast } from "sonner"
import { cn } from "@playkit/ui"
import { useTranslations, useLocale } from "next-intl"
import { SectionHeader } from "@playkit/ui"
import { getLocalizedText } from "@/lib/i18n-utils"
import {
  MessageSquare,
  Image as ImageIcon,
  Upload,
  X,
  Bot,
  Send,
  Trash2,
  Copy,
  Download,
  Settings,
  RefreshCw,
  Loader2,
  User,
  Sparkles,
  Zap,
  Cuboid,
  ExternalLink,
  Volume2,
} from "lucide-react"
import { useRegion } from "@/hooks/use-region"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
}

interface AIPlaygroundProps {
  selectedGameId: string | null
  games: Game[]
  initialModel?: { modelName: string; modelType: string } | null
  onModelUsed?: () => void
  capabilityType?: "text" | "image" | "voice" | "3d"
  initialTab?: string
}

interface Message {
  role: "user" | "assistant" | "system"
  content: string
}

interface PlatformModel {
  id: string
  model_name: string
  model_type: string
  provider: string
  is_active: boolean
  billing_mode?: 'token' | 'call' | 'hybrid'
  usd_cost_per_call?: number
  input_cost_usd_per_mtok?: number
  output_cost_usd_per_mtok?: number
  model_description?: string
  series?: string
  icon?: string | null
  // Image validation fields
  size_validation_mode?: 'enum' | 'max' | 'multiplier' | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  // Image input capability fields
  supports_image_input?: boolean
  max_input_images?: number | null
  // Audio input capability fields
  supports_audio_input?: boolean
  max_input_audios?: number | null
}

interface ThreeDTask {
  id: string
  status: 'queued' | 'running' | 'success' | 'failed' | 'banned' | 'expired'
  progress: number
  output?: {
    model?: string
    rendered_image?: string
  }
  error?: {
    code: string
    message: string
  }
}

export function AIPlayground({ selectedGameId, games, initialModel, onModelUsed, capabilityType, initialTab }: AIPlaygroundProps) {
  const t = useTranslations("dashboard.ai")
  const locale = useLocale()
  const searchParams = useSearchParams()
  const selectedGame = games.find(g => g.id === selectedGameId)

  // 价格格式化
  const formatPrice = usePriceFormatter()

  // Check if local request mode is enabled
  const isLocalMode = searchParams.get('playground_send_local_request') === 'true'
  const apiBaseUrl = isLocalMode
    ? 'http://localhost:3000'
    : (process.env.NEXT_PUBLIC_API_URL || 'https://api.playkit.ai')

  // Tab state for switching between chat, image and 3d
  const [activeTab, setActiveTab] = useState<string>(initialTab || "chat")

  // Chat state
  const [messages, setMessages] = useState<Message[]>([])
  const [inputMessage, setInputMessage] = useState("")
  const [systemPrompt, setSystemPrompt] = useState("")
  const [isStreaming, setIsStreaming] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [isStreamingResponse, setIsStreamingResponse] = useState(false)
  const [temperature, setTemperature] = useState(0.7)
  const [selectedChatModel, setSelectedChatModel] = useState("")
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const [chatImages, setChatImages] = useState<string[]>([])  // For vision/multimodal input
  const chatImageInputRef = useRef<HTMLInputElement>(null)
  const [chatAudios, setChatAudios] = useState<string[]>([])  // For audio multimodal input
  const chatAudioInputRef = useRef<HTMLInputElement>(null)

  // Image generation state
  const [imagePrompt, setImagePrompt] = useState("")
  const [imageSize, setImageSize] = useState("1024x1024")
  const [isGeneratingImage, setIsGeneratingImage] = useState(false)
  const [generatedImages, setGeneratedImages] = useState<Array<{
    url: string
    originalUrl?: string
    transparentSuccess?: boolean
  }>>([])
  const [selectedImageModel, setSelectedImageModel] = useState("")
  const [inputImages, setInputImages] = useState<string[]>([])  // For img2img
  const [isTransparent, setIsTransparent] = useState(false)  // For background removal
  const imageInputRef = useRef<HTMLInputElement>(null)

  // 3D generation state
  const [threeDPrompt, setThreeDPrompt] = useState("")
  const [isGenerating3D, setIsGenerating3D] = useState(false)
  const [threeDTasks, setThreeDTasks] = useState<ThreeDTask[]>([])
  const [selectedThreeDModel, setSelectedThreeDModel] = useState("")
  const pollingIntervals = useRef<Record<string, NodeJS.Timeout>>({})

  // Models state
  const [textModels, setTextModels] = useState<PlatformModel[]>([])
  const [imageModels, setImageModels] = useState<PlatformModel[]>([])
  const [threeDModels, setThreeDModels] = useState<PlatformModel[]>([])
  const [loadingModels, setLoadingModels] = useState(true)

  // Dev token for API calls
  const [devToken, setDevToken] = useState<string | null>(null)
  const [loadingToken, setLoadingToken] = useState(false)

  // Fetch platform models when game and token are available
  useEffect(() => {
    if (selectedGameId && devToken) {
      fetchModels()
    }
  }, [selectedGameId, devToken])

  // Fetch dev token when game is selected
  useEffect(() => {
    if (selectedGameId) {
      fetchDevToken(selectedGameId)
    }
  }, [selectedGameId])

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      Object.values(pollingIntervals.current).forEach(clearInterval)
    }
  }, [])

  // Handle initial model selection from marketplace
  useEffect(() => {
    if (initialModel && !loadingModels) {
      if (initialModel.modelType === 'text') {
        setSelectedChatModel(initialModel.modelName)
        setActiveTab('chat')
      } else if (initialModel.modelType === 'image') {
        setSelectedImageModel(initialModel.modelName)
        setActiveTab('image')
      } else if (initialModel.modelType === '3d') {
        setSelectedThreeDModel(initialModel.modelName)
        setActiveTab('3d')
      }
      onModelUsed?.()
    }
  }, [initialModel, loadingModels, onModelUsed])

  const fetchModels = async () => {
    if (!selectedGameId || !devToken) {
      setLoadingModels(false)
      return
    }
    setLoadingModels(true)
    try {
      const response = await fetch(`${apiBaseUrl}/ai/${selectedGameId}/models`, {
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        // Map API response to PlatformModel structure
        const allTemplates = (data.models || [])
          .filter((m: any) => !m.is_default)
          .map((m: any) => ({
            model_name: m.name,
            model_type: m.type,
            provider: m.provider,
            model_description: m.description,
            series: m.series,
            icon: m.icon,
            speed: m.speed,
            billing_mode: m.pricing?.billing_mode,
            billing_enabled: m.pricing?.billing_enabled,
            usd_cost_per_call: m.pricing?.usd_per_call || 0,
            input_cost_usd_per_mtok: m.pricing?.input_cost_usd_per_mtok || 0,
            output_cost_usd_per_mtok: m.pricing?.output_cost_usd_per_mtok || 0,
            is_active: true,
          }))

        // Deduplicate by model_name (keep first occurrence, which is typically recommended)
        const seenModels = new Set<string>()
        const templates = allTemplates.filter((t: PlatformModel) => {
          if (seenModels.has(t.model_name)) {
            return false
          }
          seenModels.add(t.model_name)
          return true
        })

        const textModelsList = templates.filter((t: PlatformModel) => t.model_type === 'text')
        const imageModelsList = templates.filter((t: PlatformModel) => t.model_type === 'image')
        const threeDModelsList = templates.filter((t: PlatformModel) => t.model_type === '3d')
        setTextModels(textModelsList)
        setImageModels(imageModelsList)
        setThreeDModels(threeDModelsList)

        // Auto-select first model
        if (textModelsList.length > 0 && !selectedChatModel) {
          setSelectedChatModel(textModelsList[0].model_name)
        }
        if (imageModelsList.length > 0 && !selectedImageModel) {
          setSelectedImageModel(imageModelsList[0].model_name)
        }
        if (threeDModelsList.length > 0 && !selectedThreeDModel) {
          setSelectedThreeDModel(threeDModelsList[0].model_name)
        }
      }
    } catch (error) {
      console.error("Failed to fetch models:", error)
    } finally {
      setLoadingModels(false)
    }
  }

  const fetchDevToken = async (gameId: string) => {
    setLoadingToken(true)
    try {
      const response = await fetch(`/api/games/${gameId}/tokens`)
      if (response.ok) {
        const data = await response.json()
        // Find any active token
        const validToken = data.find((t: any) => t.is_active)
        if (validToken) {
          setDevToken(validToken.id)  // token.id is the actual token string
        } else {
          // Create a new token if none exists
          const createResponse = await fetch(`/api/games/${gameId}/tokens`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Playground Token' })
          })
          if (createResponse.ok) {
            const newToken = await createResponse.json()
            setDevToken(newToken.id)  // token.id is the actual token string
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch dev token:", error)
    } finally {
      setLoadingToken(false)
    }
  }

  const handleSendMessage = async () => {
    const hasImages = chatImages.length > 0
    const hasAudios = chatAudios.length > 0
    const hasMultimodal = hasImages || hasAudios
    if ((!inputMessage.trim() && !hasMultimodal) || !selectedGameId || !devToken || !selectedChatModel) {
      if (!devToken) {
        toast.error(t("cannotGetDevToken"))
      }
      if (!selectedChatModel) {
        toast.error(t("pleaseSelectTextModel"))
      }
      return
    }

    // Build multimodal content if images or audios are present
    let userContent: string | Array<{type: string; text?: string; image_url?: {url: string}; audio?: string}> = inputMessage
    if (hasMultimodal) {
      const contentParts: Array<{type: string; text?: string; image_url?: {url: string}; audio?: string}> = []
      // Add images first
      for (const img of chatImages) {
        contentParts.push({ type: "image_url", image_url: { url: img } })
      }
      // Add audios
      for (const audio of chatAudios) {
        contentParts.push({ type: "audio", audio: audio })
      }
      // Add text if present
      if (inputMessage.trim()) {
        contentParts.push({ type: "text", text: inputMessage })
      }
      userContent = contentParts
    }

    // For local display, store text + image/audio info
    let displayContent = inputMessage
    if (hasImages) {
      displayContent = `[${chatImages.length} ${t("images")}] ${displayContent}`.trim()
    }
    if (hasAudios) {
      displayContent = `[${chatAudios.length} audios] ${displayContent}`.trim()
    }
    const userMessage: Message = { role: "user", content: displayContent }
    setMessages(prev => [...prev, userMessage])
    setInputMessage("")
    setChatImages([])  // Clear images after sending
    setChatAudios([])  // Clear audios after sending
    setIsSending(true)

    // Build API message with proper multimodal format
    const apiUserMessage = { role: "user" as const, content: userContent }

    // Build messages array - convert previous messages to proper format
    const apiMessages = [
      ...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []),
      ...messages.map(m => ({ role: m.role as "user" | "assistant" | "system", content: m.content })),
      apiUserMessage
    ]

    try {
      const response = await fetch(`${apiBaseUrl}/ai/${selectedGameId}/v2/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${devToken}`
        },
        body: JSON.stringify({
          model: selectedChatModel,
          messages: apiMessages,
          temperature,
          stream: isStreaming
        })
      })

      if (!response.ok) {
        await handleAPIError(response, "/ai/v2/chat", t("requestFailed"), {
          model: selectedChatModel,
          gameId: selectedGameId,
          isStreaming,
          messageCount: messages.length
        })
      }

      if (isStreaming && response.body) {
        // Handle streaming response
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let assistantMessage = ""

        setMessages(prev => [...prev, { role: "assistant", content: "" }])
        setIsStreamingResponse(true)

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value)
          const lines = chunk.split('\n')

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6)
              if (data === '[DONE]') continue

              try {
                const parsed = JSON.parse(data)
                // Support both OpenAI format and custom format
                let delta = ""
                if (parsed.type === 'text-delta' && parsed.delta) {
                  // Custom streaming format: {"type":"text-delta","delta":"..."}
                  delta = parsed.delta
                } else if (parsed.choices?.[0]?.delta?.content) {
                  // OpenAI format: {"choices":[{"delta":{"content":"..."}}]}
                  delta = parsed.choices[0].delta.content
                }

                if (delta) {
                  assistantMessage += delta
                  setMessages(prev => {
                    const newMessages = [...prev]
                    newMessages[newMessages.length - 1] = {
                      role: "assistant",
                      content: assistantMessage
                    }
                    return newMessages
                  })
                }
              } catch (e) {
                // Ignore parse errors for incomplete chunks
              }
            }
          }
        }
        setIsStreamingResponse(false)
      } else {
        // Handle non-streaming response
        const data = await response.json()
        // Support both OpenAI format and custom format
        const content = data.choices?.[0]?.message?.content || data.text || data.content || ""
        setMessages(prev => [...prev, { role: "assistant", content }])
      }
    } catch (error) {
      console.error("Chat error:", error)
      // API errors are already captured in handleAPIError, only capture other errors
      if (!(error instanceof Error && error.message.includes(t("requestFailed")))) {
        Sentry.captureException(error, {
          tags: { feature: "ai-playground", action: "chat" },
          extra: { model: selectedChatModel, gameId: selectedGameId, isStreaming }
        })
      }
      toast.error(error instanceof Error ? error.message : t("sendFailed"))
      // Remove the empty assistant message if streaming failed
      setMessages(prev => {
        if (prev[prev.length - 1]?.role === "assistant" && !prev[prev.length - 1]?.content) {
          return prev.slice(0, -1)
        }
        return prev
      })
    } finally {
      setIsSending(false)
      setIsStreamingResponse(false)
    }
  }

  // Handle image file upload for img2img
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]
    if (!file.type.startsWith('image/')) {
      toast.error(t("pleaseSelectImage"))
      return
    }

    // Convert to base64
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result as string
      setInputImages(prev => [...prev, base64])
    }
    reader.readAsDataURL(file)

    // Reset input
    if (imageInputRef.current) {
      imageInputRef.current.value = ''
    }
  }

  const removeInputImage = (index: number) => {
    setInputImages(prev => prev.filter((_, i) => i !== index))
  }

  // Handle chat image file upload for vision/multimodal
  const handleChatImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]
    if (!file.type.startsWith('image/')) {
      toast.error(t("pleaseSelectImage"))
      return
    }

    // Convert to base64
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result as string
      setChatImages(prev => [...prev, base64])
    }
    reader.readAsDataURL(file)

    // Reset input
    if (chatImageInputRef.current) {
      chatImageInputRef.current.value = ''
    }
  }

  const removeChatImage = (index: number) => {
    setChatImages(prev => prev.filter((_, i) => i !== index))
  }

  // Handle chat audio file upload for multimodal
  const handleChatAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const file = files[0]
    if (!file.type.startsWith('audio/')) {
      toast.error("Please select an audio file")
      return
    }

    // Convert to base64
    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result as string
      setChatAudios(prev => [...prev, base64])
    }
    reader.readAsDataURL(file)

    // Reset input
    if (chatAudioInputRef.current) {
      chatAudioInputRef.current.value = ''
    }
  }

  const removeChatAudio = (index: number) => {
    setChatAudios(prev => prev.filter((_, i) => i !== index))
  }

  const handleGenerateImage = async () => {
    // Either prompt or images is required
    const hasInputImages = inputImages.length > 0
    if (!imagePrompt.trim() && !hasInputImages) {
      toast.error(t("pleaseEnterPromptOrImage"))
      return
    }
    if (!selectedGameId || !devToken || !selectedImageModel) {
      if (!devToken) {
        toast.error(t("cannotGetDevToken"))
      }
      if (!selectedImageModel) {
        toast.error(t("pleaseSelectImageModel"))
      }
      return
    }

    setIsGeneratingImage(true)

    try {
      // Build request body
      const requestBody: any = {
        model: selectedImageModel,
        size: imageSize,
        n: 1
      }

      // Add prompt if provided
      if (imagePrompt.trim()) {
        requestBody.prompt = imagePrompt
      }

      // Add input images for img2img
      if (hasInputImages) {
        requestBody.images = inputImages
      }

      // Add transparent option for background removal
      if (isTransparent) {
        requestBody.transparent = true
      }

      const response = await fetch(`${apiBaseUrl}/ai/${selectedGameId}/v2/image`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${devToken}`
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        await handleAPIError(response, "/ai/v2/image", t("requestFailed"), {
          model: selectedImageModel,
          gameId: selectedGameId,
          imageSize,
          isTransparent
        })
      }

      const data = await response.json()
      const imageData = data.data?.[0]
      if (imageData) {
        // Support both URL and base64 formats
        const imageUrl = imageData.url || (imageData.b64_json ? `data:image/png;base64,${imageData.b64_json}` : null)
        const originalUrl = imageData.b64_json_original ? `data:image/png;base64,${imageData.b64_json_original}` : undefined
        if (imageUrl) {
          setGeneratedImages(prev => [{
            url: imageUrl,
            originalUrl,
            transparentSuccess: imageData.transparent_success
          }, ...prev])
          if (isTransparent) {
            if (imageData.transparent_success) {
              toast.success(t("imageGeneratedWithTransparent"))
            } else {
              toast.warning(t("imageGeneratedTransparentFailed"))
            }
          } else {
            toast.success(t("imageGeneratedSuccess"))
          }
        }
      }
    } catch (error) {
      console.error("Image generation error:", error)
      // API errors are already captured in handleAPIError, only capture other errors
      if (!(error instanceof Error && error.message.includes(t("requestFailed")))) {
        Sentry.captureException(error, {
          tags: { feature: "ai-playground", action: "image-generation" },
          extra: { model: selectedImageModel, gameId: selectedGameId, imageSize }
        })
      }
      toast.error(error instanceof Error ? error.message : t("imageGenerateFailed"))
    } finally {
      setIsGeneratingImage(false)
    }
  }

  const handleGenerate3D = async () => {
    if (!threeDPrompt.trim() || !selectedGameId || !devToken || !selectedThreeDModel) {
      if (!devToken) {
        toast.error(t("cannotGetDevToken"))
      }
      if (!selectedThreeDModel) {
        toast.error(t("pleaseSelectThreeDModel"))
      }
      return
    }

    setIsGenerating3D(true)

    try {
      const response = await fetch(`${apiBaseUrl}/ai/${selectedGameId}/v2/3d`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${devToken}`
        },
        body: JSON.stringify({
          model: selectedThreeDModel,
          prompt: threeDPrompt,
        })
      })

      if (!response.ok) {
        await handleAPIError(response, "/ai/v2/3d", t("requestFailed"), {
          model: selectedThreeDModel,
          gameId: selectedGameId
        })
      }

      const task = await response.json()
      setThreeDTasks(prev => [{
        id: task.task_id,
        status: task.status,
        progress: task.progress
      }, ...prev])

      // Start polling
      startPolling3DTask(task.task_id, task.poll_interval || 5)
      
    } catch (error) {
      console.error("3D generation error:", error)
      // API errors are already captured in handleAPIError, only capture other errors
      if (!(error instanceof Error && error.message.includes(t("requestFailed")))) {
        Sentry.captureException(error, {
          tags: { feature: "ai-playground", action: "3d-generation" },
          extra: { model: selectedThreeDModel, gameId: selectedGameId }
        })
      }
      toast.error(error instanceof Error ? error.message : t("threeDGenerateFailed"))
    } finally {
      setIsGenerating3D(false)
    }
  }

  const startPolling3DTask = (taskId: string, interval: number) => {
    if (pollingIntervals.current[taskId]) return

    const poll = async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/ai/${selectedGameId}/v2/3d/${taskId}`, {
          headers: {
            'Authorization': `Bearer ${devToken}`
          }
        })

        if (!response.ok) {
          console.error("Polling failed:", response.status)
          return
        }

        const taskStatus = await response.json()
        
        setThreeDTasks(prev => prev.map(t => 
          t.id === taskId ? {
            ...t,
            status: taskStatus.status,
            progress: taskStatus.progress,
            output: taskStatus.output,
            error: taskStatus.error
          } : t
        ))

        if (['success', 'failed', 'banned', 'expired'].includes(taskStatus.status)) {
          clearInterval(pollingIntervals.current[taskId])
          delete pollingIntervals.current[taskId]
          
          if (taskStatus.status === 'success') {
            toast.success(t("taskSuccess"))
          } else if (taskStatus.status === 'failed') {
            toast.error(`${t("taskFailed")}: ${taskStatus.error?.message || 'Unknown error'}`)
          }
        }
      } catch (error) {
        console.error("Polling error:", error)
        Sentry.captureException(error, {
          tags: {
            feature: "ai-playground",
            action: "3d-polling"
          },
          extra: {
            taskId,
            gameId: selectedGameId
          }
        })
      }
    }

    // Poll immediately then set interval
    poll()
    pollingIntervals.current[taskId] = setInterval(poll, interval * 1000)
  }

  const clearMessages = () => {
    setMessages([])
  }

  const copyMessage = (content: string) => {
    navigator.clipboard.writeText(content)
    toast.success(t("copiedToClipboard"))
  }

  // Get selected model details
  const selectedChatModelDetails = textModels.find(m => m.model_name === selectedChatModel)
  const selectedImageModelDetails = imageModels.find(m => m.model_name === selectedImageModel)
  const selectedThreeDModelDetails = threeDModels.find(m => m.model_name === selectedThreeDModel)

  // Get available image sizes based on model validation
  const getAvailableImageSizes = useCallback((model: PlatformModel | undefined) => {
    const defaultSizes = [
      { value: "1024x1024", label: t("sizeSquare") },
      { value: "1792x1024", label: t("sizeLandscape") },
      { value: "1024x1792", label: t("sizePortrait") },
      { value: "512x512", label: t("sizeSmall") },
    ]

    if (!model || !model.size_validation_mode) {
      return defaultSizes
    }

    if (model.size_validation_mode === 'enum' && model.size_validation_enum) {
      return model.size_validation_enum.map(size => ({
        value: size,
        label: size
      }))
    }

    // For max or multiplier modes, return default sizes that fit within constraints
    if (model.size_validation_mode === 'max') {
      const maxW = model.size_validation_max_width || 4096
      const maxH = model.size_validation_max_height || 4096
      return defaultSizes.filter(s => {
        const [w, h] = s.value.split('x').map(Number)
        return w <= maxW && h <= maxH
      })
    }

    return defaultSizes
  }, [t])

  const availableImageSizes = getAvailableImageSizes(selectedImageModelDetails)

  // Reset image size if current selection is not available
  useEffect(() => {
    if (selectedImageModelDetails && availableImageSizes.length > 0) {
      const isCurrentSizeValid = availableImageSizes.some(s => s.value === imageSize)
      if (!isCurrentSizeValid) {
        setImageSize(availableImageSizes[0].value)
      }
    }
  }, [selectedImageModelDetails, availableImageSizes, imageSize])

  // Get billing mode display text
  const getBillingInfo = useCallback((model: PlatformModel) => {
    if (!model.billing_mode) return t("hybridBilling")
    switch (model.billing_mode) {
      case "token":
        if (Number(model.input_cost_usd_per_mtok || 0) <= 0 && Number(model.output_cost_usd_per_mtok || 0) > 0) {
          return t("tokenBillingFreeInput")
        } else if (Number(model.output_cost_usd_per_mtok || 0) <= 0) {
          return t("tokenBillingFreeOutput")
        }
        return t("tokenBilling")
      case "call":
        return t("perCallBilling")
      case "hybrid":
        if (Number(model.usd_cost_per_call || 0) <= 0) {
          return t("hybridBillingFreeCall")
        }
        return t("hybridBilling")
      default:
        return t("hybridBilling")
    }
  }, [t])

  // Model card component
  const ModelCard = ({ model }: { model: PlatformModel }) => (
    <div className="mt-3 p-3 bg-gray-50 rounded-lg border text-sm">
      <div className="flex items-center gap-2 mb-2">
        <ModelIcon
          provider={model.provider}
          modelName={model.model_name}
          icon={model.icon}
          className="h-6 w-6"
        />
        <span className="font-medium truncate">{model.model_name}</span>
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        <Badge variant="outline" className="text-xs">
          {model.model_type === 'text' ? t("text") : model.model_type === 'image' ? t("image") : '3D'}
        </Badge>
        {model.series && (
          <Badge variant="secondary" className="text-xs">
            {model.series}
          </Badge>
        )}
        <Badge variant="outline" className="text-xs">
          {getBillingInfo(model)}
        </Badge>
      </div>
      {getLocalizedText(model.model_description, locale) && (
        <p className="text-xs text-gray-500 line-clamp-2 mb-2">{getLocalizedText(model.model_description, locale)}</p>
      )}
      <div className="space-y-1 text-xs text-gray-600">
        {model.billing_mode !== 'token' && (
          <div className="flex justify-between">
            <span>{t("perCall")}</span>
            <span className="font-mono">{formatPrice(Number(model.usd_cost_per_call || 0), 4)}/{t("perCallUnit")}</span>
          </div>
        )}
        {model.billing_mode !== 'call' && (
          <>
            <div className="flex justify-between">
              <span>{t("input")}</span>
              <span className="font-mono">{formatPrice(Number(model.input_cost_usd_per_mtok || 0), 4)}/M tokens</span>
            </div>
            <div className="flex justify-between">
              <span>{t("output")}</span>
              <span className="font-mono">{formatPrice(Number(model.output_cost_usd_per_mtok || 0), 4)}/M tokens</span>
            </div>
          </>
        )}
        {/* Image size validation info */}
        {model.model_type === 'image' && model.size_validation_mode && (
          <div className="mt-2 pt-2 border-t border-gray-200">
            <div className="flex justify-between">
              <span>{t("sizeLimit")}</span>
              <span className="font-mono">
                {model.size_validation_mode === 'enum' && model.size_validation_enum
                  ? t("sizeLimitEnum", { count: model.size_validation_enum.length })
                  : model.size_validation_mode === 'max'
                  ? t("sizeLimitMax", { width: model.size_validation_max_width ?? 0, height: model.size_validation_max_height ?? 0 })
                  : model.size_validation_mode === 'multiplier'
                  ? t("sizeLimitMultiplier", { value: model.size_validation_multiplier ?? 0 })
                  : t("sizeLimitNone")}
              </span>
            </div>
            {model.size_validation_mode === 'enum' && model.size_validation_enum && (
              <div className="mt-1 text-[10px] text-gray-400">
                {t("available")}: {model.size_validation_enum.join(', ')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )

  if (!selectedGame) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center space-y-4">
          <Sparkles className="h-12 w-12 text-gray-300 mx-auto" />
          <h2 className="text-xl font-semibold text-gray-900">{t("playgroundTitle")}</h2>
          <p className="text-gray-600">{t("selectGameForPlayground")}</p>
        </div>
      </div>
    )
  }

  if (loadingModels || loadingToken) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <LoadingSpinner />
      </div>
    )
  }

  return (
    <div className="space-y-6 h-full">
      {/* Header */}
      <SectionHeader
        title={t("playgroundTitle")}
        subtitle={t("playgroundSubtitle", { gameName: selectedGame.name })}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
        {!capabilityType && (
          <TabsList className="grid w-full grid-cols-3 lg:w-[600px]">
            <TabsTrigger value="chat" className="gap-2">
              <MessageSquare className="h-4 w-4" />
              {t("chatTab")}
            </TabsTrigger>
            <TabsTrigger value="image" className="gap-2">
              <ImageIcon className="h-4 w-4" />
              {t("imageTab")}
            </TabsTrigger>
            <TabsTrigger value="3d" className="gap-2">
              <Cuboid className="h-4 w-4" />
              {t("threeDTab")}
            </TabsTrigger>
          </TabsList>
        )}

        {/* Chat Tab */}
        <TabsContent value="chat" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Settings Panel */}
            <Card className="lg:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Settings className="h-4 w-4" />
                  {t("settingsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("modelLabel")}</Label>
                  <Select value={selectedChatModel} onValueChange={setSelectedChatModel}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("selectModelPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {textModels.map((model) => (
                        <SelectItem key={model.id} value={model.model_name}>
                          {model.model_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedChatModelDetails && <ModelCard model={selectedChatModelDetails} />}
                </div>

                <div className="space-y-2">
                  <Label>{t("temperature")}: {temperature}</Label>
                  <Slider
                    value={[temperature]}
                    onValueChange={([v]) => setTemperature(v)}
                    min={0}
                    max={2}
                    step={0.1}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label>{t("streamResponse")}</Label>
                  <Switch checked={isStreaming} onCheckedChange={setIsStreaming} />
                </div>

                <div className="space-y-2">
                  <Label>{t("systemPrompt")}</Label>
                  <Textarea
                    placeholder={t("systemPromptPlaceholder")}
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    className="min-h-[100px] text-sm"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Chat Panel */}
            <Card className="lg:col-span-3 flex flex-col">
              <CardHeader className="pb-3 flex-row items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  {t("conversation")}
                </CardTitle>
                <Button variant="ghost" size="sm" onClick={clearMessages}>
                  <Trash2 className="h-4 w-4 mr-1" />
                  {t("clear")}
                </Button>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col">
                {/* Messages */}
                <ScrollArea className="flex-1 h-[400px] pr-4">
                  {messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400">
                      <Bot className="h-12 w-12 mb-4" />
                      <p>{t("startConversation")}</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {messages.map((msg, idx) => (
                        <div
                          key={idx}
                          className={cn(
                            "flex gap-3 p-3 rounded-lg",
                            msg.role === "user" ? "bg-blue-50" : "bg-gray-50"
                          )}
                        >
                          <div className={cn(
                            "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
                            msg.role === "user" ? "bg-blue-500 text-white" : "bg-gray-500 text-white"
                          )}>
                            {msg.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-medium">
                                {msg.role === "user" ? t("you") : "AI"}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => copyMessage(msg.content)}
                              >
                                <Copy className="h-3 w-3" />
                              </Button>
                            </div>
                            <p className="text-sm whitespace-pre-wrap break-words">
                              {msg.content}
                              {isStreamingResponse && idx === messages.length - 1 && msg.role === "assistant" && (
                                <span className="inline-block w-2 h-4 ml-0.5 bg-gray-500 rounded-sm animate-pulse" />
                              )}
                            </p>
                          </div>
                        </div>
                      ))}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </ScrollArea>

                {/* Input */}
                <div className="mt-4 pt-4 border-t space-y-2">
                  {/* Image preview - only show if model supports image input */}
                  {selectedChatModelDetails?.supports_image_input && chatImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {chatImages.map((img, idx) => (
                        <div key={idx} className="relative group">
                          <img
                            src={img}
                            alt={`Chat image ${idx + 1}`}
                            className="h-16 w-16 object-cover rounded-lg border"
                          />
                          <button
                            onClick={() => removeChatImage(idx)}
                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Audio preview - only show if model supports audio input */}
                  {selectedChatModelDetails?.supports_audio_input && chatAudios.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {chatAudios.map((audio, idx) => (
                        <div key={idx} className="relative group flex items-center gap-2 bg-muted rounded-lg px-3 py-2">
                          <Volume2 className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm">Audio {idx + 1}</span>
                          <button
                            onClick={() => removeChatAudio(idx)}
                            className="ml-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    {/* Image upload button - only show if model supports image input */}
                    {selectedChatModelDetails?.supports_image_input && (
                      <>
                        <input
                          ref={chatImageInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleChatImageUpload}
                          className="hidden"
                          multiple={selectedChatModelDetails.max_input_images === null || (selectedChatModelDetails.max_input_images ?? 0) > 1}
                        />
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => chatImageInputRef.current?.click()}
                          disabled={
                            isSending ||
                            (selectedChatModelDetails.max_input_images !== null &&
                              selectedChatModelDetails.max_input_images !== undefined &&
                              chatImages.length >= selectedChatModelDetails.max_input_images)
                          }
                          title={
                            selectedChatModelDetails.max_input_images !== null && selectedChatModelDetails.max_input_images !== undefined
                              ? `${t("uploadImageForVision")} (${chatImages.length}/${selectedChatModelDetails.max_input_images})`
                              : t("uploadImageForVision")
                          }
                        >
                          <ImageIcon className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    {/* Audio upload button - only show if model supports audio input */}
                    {selectedChatModelDetails?.supports_audio_input && (
                      <>
                        <input
                          ref={chatAudioInputRef}
                          type="file"
                          accept="audio/*"
                          onChange={handleChatAudioUpload}
                          className="hidden"
                          multiple={selectedChatModelDetails.max_input_audios === null || (selectedChatModelDetails.max_input_audios ?? 0) > 1}
                        />
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => chatAudioInputRef.current?.click()}
                          disabled={
                            isSending ||
                            (selectedChatModelDetails.max_input_audios !== null &&
                              selectedChatModelDetails.max_input_audios !== undefined &&
                              chatAudios.length >= selectedChatModelDetails.max_input_audios)
                          }
                          title={
                            selectedChatModelDetails.max_input_audios !== null && selectedChatModelDetails.max_input_audios !== undefined
                              ? `Upload audio (${chatAudios.length}/${selectedChatModelDetails.max_input_audios})`
                              : "Upload audio"
                          }
                        >
                          <Volume2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    <Input
                      placeholder={chatImages.length > 0 || chatAudios.length > 0 ? t("describeImagePlaceholder") : t("inputMessagePlaceholder")}
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSendMessage()
                        }
                      }}
                      disabled={isSending}
                      className="flex-1"
                    />
                    <Button onClick={handleSendMessage} disabled={isSending || (!inputMessage.trim() && chatImages.length === 0)}>
                      {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Image Tab */}
        <TabsContent value="image" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Image Settings */}
            <Card className="lg:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Settings className="h-4 w-4" />
                  {t("settingsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("modelLabel")}</Label>
                  <Select value={selectedImageModel} onValueChange={setSelectedImageModel}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("selectModelPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {imageModels.map((model) => (
                        <SelectItem key={model.id} value={model.model_name}>
                          {model.model_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedImageModelDetails && <ModelCard model={selectedImageModelDetails} />}
                </div>

                <div className="space-y-2">
                  <Label>{t("imageSize")}</Label>
                  <Select value={imageSize} onValueChange={setImageSize}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {availableImageSizes.map((size) => (
                        <SelectItem key={size.value} value={size.value}>
                          {size.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>{t("transparentBackground")}</Label>
                    <p className="text-xs text-muted-foreground">{t("transparentBackgroundHint")}</p>
                  </div>
                  <Switch checked={isTransparent} onCheckedChange={setIsTransparent} />
                </div>

                {/* Input Images for img2img - only show if model supports image input */}
                {selectedImageModelDetails?.supports_image_input && (
                  <div className="space-y-2">
                    <Label>{t("inputImages")}</Label>
                    <div className="space-y-2">
                      {inputImages.length > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                          {inputImages.map((img, idx) => (
                            <div key={idx} className="relative group">
                              <img
                                src={img}
                                alt={`Input ${idx + 1}`}
                                className="w-full h-20 object-cover rounded border"
                              />
                              <button
                                onClick={() => removeInputImage(idx)}
                                className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={selectedImageModelDetails?.max_input_images ? inputImages.length >= selectedImageModelDetails.max_input_images : false}
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        {t("uploadImage")}
                        {selectedImageModelDetails?.max_input_images && (
                          <span className="ml-1 text-xs text-muted-foreground">
                            ({inputImages.length}/{selectedImageModelDetails.max_input_images})
                          </span>
                        )}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        {t("img2imgHint")}
                        {selectedImageModelDetails?.max_input_images && (
                          <span className="block mt-1">
                            最多支持 {selectedImageModelDetails.max_input_images} 张图像
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label>{t("imageDescription")}</Label>
                  <Textarea
                    placeholder={t("imageDescriptionPlaceholder")}
                    value={imagePrompt}
                    onChange={(e) => setImagePrompt(e.target.value)}
                    className="min-h-[100px] text-sm"
                  />
                </div>

                <Button
                  className="w-full"
                  onClick={handleGenerateImage}
                  disabled={isGeneratingImage || (!imagePrompt.trim() && inputImages.length === 0)}
                >
                  {isGeneratingImage ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t("generating")}
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4 mr-2" />
                      {t("generateImage")}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* Generated Images */}
            <Card className="lg:col-span-3">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <ImageIcon className="h-4 w-4" />
                  {t("generatedResults")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {generatedImages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-[400px] text-gray-400 border-2 border-dashed rounded-lg">
                    <ImageIcon className="h-12 w-12 mb-4" />
                    <p>{t("imagesWillShowHere")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {generatedImages.map((image, idx) => (
                      <div key={idx} className="space-y-2">
                        {/* Main image (transparent if available) */}
                        <div className="relative group">
                          {/* Checkerboard background for transparent images */}
                          <div 
                            className={cn(
                              "rounded-lg overflow-hidden",
                              image.transparentSuccess && "bg-[length:20px_20px]"
                            )}
                            style={image.transparentSuccess ? {
                              backgroundImage: "linear-gradient(45deg, #e0e0e0 25%, transparent 25%), linear-gradient(-45deg, #e0e0e0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e0e0e0 75%), linear-gradient(-45deg, transparent 75%, #e0e0e0 75%)",
                              backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px"
                            } : undefined}
                          >
                            <img
                              src={image.url}
                              alt={`Generated ${idx + 1}`}
                              className="w-full rounded-lg border"
                            />
                          </div>
                          {image.transparentSuccess !== undefined && (
                            <Badge 
                              variant={image.transparentSuccess ? "default" : "secondary"}
                              className="absolute top-2 left-2"
                            >
                              {image.transparentSuccess ? t("transparentSuccess") : t("transparentFailed")}
                            </Badge>
                          )}
                          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                            <Button
                              variant="secondary"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => window.open(image.url, '_blank')}
                              title={t("downloadImage")}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        {/* Original image thumbnail (if transparent was applied) */}
                        {image.originalUrl && (
                          <div className="relative group">
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                              <span>{t("originalImage")}</span>
                            </div>
                            <img
                              src={image.originalUrl}
                              alt={`Original ${idx + 1}`}
                              className="w-full max-h-32 object-contain rounded border cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => window.open(image.originalUrl, '_blank')}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 3D Tab */}
        <TabsContent value="3d" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* 3D Settings */}
            <Card className="lg:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Settings className="h-4 w-4" />
                  {t("settingsTitle")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("modelLabel")}</Label>
                  <Select value={selectedThreeDModel} onValueChange={setSelectedThreeDModel}>
                    <SelectTrigger>
                      <SelectValue placeholder={t("selectModelPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {threeDModels.map((model) => (
                        <SelectItem key={model.id} value={model.model_name}>
                          {model.model_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedThreeDModelDetails && <ModelCard model={selectedThreeDModelDetails} />}
                </div>

                <div className="space-y-2">
                  <Label>{t("threeDDescription")}</Label>
                  <Textarea
                    placeholder={t("threeDDescriptionPlaceholder")}
                    value={threeDPrompt}
                    onChange={(e) => setThreeDPrompt(e.target.value)}
                    className="min-h-[120px] text-sm"
                  />
                </div>

                <Button
                  className="w-full"
                  onClick={handleGenerate3D}
                  disabled={isGenerating3D || !threeDPrompt.trim()}
                >
                  {isGenerating3D ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t("generating")}
                    </>
                  ) : (
                    <>
                      <Cuboid className="h-4 w-4 mr-2" />
                      {t("generateThreeD")}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* 3D Tasks/Results */}
            <Card className="lg:col-span-3">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Cuboid className="h-4 w-4" />
                  {t("threeDResults")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {threeDTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-[400px] text-gray-400 border-2 border-dashed rounded-lg">
                    <Cuboid className="h-12 w-12 mb-4" />
                    <p>{t("threeDWillShowHere")}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {threeDTasks.map((task) => (
                      <Card key={task.id} className="overflow-hidden">
                        <div className="aspect-square relative bg-muted flex items-center justify-center">
                          {task.status === 'success' && task.output?.rendered_image ? (
                            <img
                              src={task.output.rendered_image}
                              alt="3D Result"
                              className="w-full h-full object-contain"
                            />
                          ) : task.status === 'failed' || task.status === 'banned' ? (
                            <div className="text-center p-4">
                              <Trash2 className="h-12 w-12 text-destructive mx-auto mb-2 opacity-20" />
                              <p className="text-sm text-destructive font-medium">{t("taskFailed")}</p>
                              {task.error && <p className="text-xs text-muted-foreground mt-1">{task.error.message}</p>}
                            </div>
                          ) : (
                            <div className="text-center p-4">
                              <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto mb-2 opacity-20" />
                              <p className="text-sm font-medium">{t("taskRunning")}</p>
                              <div className="mt-4 w-48 mx-auto">
                                <Slider value={[task.progress]} max={100} disabled className="h-1" />
                                <p className="text-[10px] text-muted-foreground mt-1">{task.progress}%</p>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="p-3 border-t bg-card flex items-center justify-between">
                          <div className="text-xs text-muted-foreground truncate mr-2">
                            ID: {task.id}
                          </div>
                          {task.status === 'success' && task.output?.model && (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs"
                                onClick={() => window.open(task.output?.model, '_blank')}
                              >
                                <Download className="h-3 w-3 mr-1" />
                                {t("downloadModel")}
                              </Button>
                            </div>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
