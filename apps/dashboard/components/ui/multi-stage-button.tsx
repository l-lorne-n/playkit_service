"use client"

import { motion, AnimatePresence } from "framer-motion"
import { ReactNode, useState } from "react"
import { Button } from "@playkit/ui/button"
import { Loader2, Check, X } from "lucide-react"

type ButtonStage = "idle" | "loading" | "success" | "error"

interface MultiStageButtonProps {
  children: ReactNode
  onClick?: () => Promise<void> | void
  className?: string
  size?: "sm" | "default" | "lg"
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  successMessage?: string
  errorMessage?: string
  loadingMessage?: string
  disabled?: boolean
}

export function MultiStageButton({
  children,
  onClick = () => {},
  className = "",
  size = "default",
  variant = "default",
  successMessage = "成功",
  errorMessage = "失败",
  loadingMessage = "处理中...",
  disabled = false
}: MultiStageButtonProps) {
  const [stage, setStage] = useState<ButtonStage>("idle")

  const handleClick = async () => {
    if (disabled || stage !== "idle") return

    setStage("loading")
    
    try {
      await onClick()
      setStage("success")
      
      // Auto reset after success
      setTimeout(() => {
        setStage("idle")
      }, 2000)
    } catch (error) {
      console.error("Button action failed:", error)
      setStage("error")
      
      // Auto reset after error
      setTimeout(() => {
        setStage("idle")
      }, 3000)
    }
  }

  const getButtonVariant = () => {
    switch (stage) {
      case "success":
        return "default"
      case "error":
        return "destructive"
      default:
        return variant
    }
  }

  const stageVariants = {
    idle: { scale: 1, width: "auto" },
    loading: { scale: 0.98, width: "auto" },
    success: { scale: 1.02, width: "auto" },
    error: { scale: 0.98, width: "auto" }
  }

  const contentVariants = {
    enter: {
      opacity: 1,
      x: 0,
      transition: { duration: 0.2, ease: "easeOut" as const }
    },
    exit: {
      opacity: 0,
      x: -10,
      transition: { duration: 0.15, ease: "easeIn" as const }
    }
  }

  const renderContent = () => {
    switch (stage) {
      case "loading":
        return (
          <motion.div
            key="loading"
            variants={contentVariants}
            initial={{ opacity: 0, x: 10 }}
            animate="enter"
            exit="exit"
            className="flex items-center"
          >
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
            {loadingMessage}
          </motion.div>
        )
      case "success":
        return (
          <motion.div
            key="success"
            variants={contentVariants}
            initial={{ opacity: 0, x: 10 }}
            animate="enter"
            exit="exit"
            className="flex items-center"
          >
            <Check className="w-4 h-4 mr-2" />
            {successMessage}
          </motion.div>
        )
      case "error":
        return (
          <motion.div
            key="error"
            variants={contentVariants}
            initial={{ opacity: 0, x: 10 }}
            animate="enter"
            exit="exit"
            className="flex items-center"
          >
            <X className="w-4 h-4 mr-2" />
            {errorMessage}
          </motion.div>
        )
      default:
        return (
          <motion.div
            key="idle"
            variants={contentVariants}
            initial={{ opacity: 0, x: 10 }}
            animate="enter"
            exit="exit"
          >
            {children}
          </motion.div>
        )
    }
  }

  return (
    <motion.div
      variants={stageVariants}
      animate={stage}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      whileHover={stage === "idle" ? { scale: 1.02 } : {}}
      whileTap={stage === "idle" ? { scale: 0.98 } : {}}
    >
      <Button
        variant={getButtonVariant()}
        size={size}
        className={`min-w-[100px] transition-colors duration-200 ${className}`}
        onClick={handleClick}
        disabled={disabled || stage !== "idle"}
      >
        <AnimatePresence mode="wait">
          {renderContent()}
        </AnimatePresence>
      </Button>
    </motion.div>
  )
}