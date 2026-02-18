"use client"

import { useState } from "react"
import { Button } from "@playkit/ui/button"
import { CopyIcon, CheckIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface CopyButtonProps {
  text: string
  className?: string
  disabled?: boolean
}

export function CopyButton({ text, className, disabled = false }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (disabled) return

    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error("Failed to copy text: ", err)
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleCopy} disabled={disabled} className={cn("h-8 w-8 p-0", className)}>
      {copied ? <CheckIcon className="h-4 w-4 text-green-600" /> : <CopyIcon className="h-4 w-4" />}
    </Button>
  )
}
