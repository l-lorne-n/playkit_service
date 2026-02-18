"use client"

import { motion } from "framer-motion"
import { useState, useEffect, useRef } from "react"
import Image from "next/image"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import { useTranslations } from "next-intl"

interface AnimatedHeroProps {
  className?: string
}

// Text splitting function
const splitText = (text: string) => {
  return text.split("").map((char, index) => ({
    char,
    index
  }))
}

// Single character animation component
const AnimatedChar = ({ char, index, delay = 0 }: { char: string; index: number; delay?: number }) => {
  return (
    <ErrorBoundary name={`AnimatedChar-${index}`}>
      <motion.span
        initial={{ opacity: 0, y: 20, rotateX: -90 }}
        animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{
          duration: 0.6,
          delay: delay + index * 0.03,
          ease: [0.22, 1, 0.36, 1]
        }}
        className="inline-block"
        style={{ transformOrigin: "center bottom" }}
      >
        {char === " " ? "\u00A0" : char}
      </motion.span>
    </ErrorBoundary>
  )
}

// Cycling text component (without background)
const CyclingText = ({ options, delay = 0, className = "", textColor = "text-gray-900", currentIndex, isVisible }: { options: string[]; delay?: number; className?: string; textColor?: string; currentIndex: number; isVisible: boolean }) => {
  const displayText = options[currentIndex % options.length]

  return (
    <ErrorBoundary name={`CyclingText-${currentIndex}`}>
      <motion.div
        className={`inline-block ${className}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: delay - 0.2 }}
      >
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
          animate={{
            opacity: isVisible ? 1 : 0,
            y: isVisible ? 0 : -20,
            filter: isVisible ? "blur(0px)" : "blur(8px)"
          }}
          transition={{ duration: 0.5, ease: "easeInOut" }}
          className={`relative whitespace-nowrap ${textColor}`}
        >
          {splitText(displayText).map(({ char, index }) => (
            <AnimatedChar
              key={`${currentIndex}-${index}`}
              char={char}
              index={index}
              // Delay entrance animation until the component is visible
              delay={isVisible ? (currentIndex === 0 ? delay : 0.2) : -0.5}
            />
          ))}
        </motion.div>
      </motion.div>
    </ErrorBoundary>
  )
}

// Game Gallery component that syncs with goodie options
const GameGallery = ({ currentIndex, isVisible }: { currentIndex: number; isVisible: boolean }) => {
  const t = useTranslations("homepage.hero.gameExamples")

  // Placeholder game data that corresponds to goodie options
  const gameImages = [
    "/sample_games/hamlet.png",
    "/sample_games/evolution.jpg",
    "/sample_games/debate.png",
    "/sample_games/westward.png",
    "/sample_games/rules.png"
  ]

  const currentGameIndex = currentIndex % gameImages.length
  const currentGame = {
    title: t(`${currentGameIndex}.title`),
    description: t(`${currentGameIndex}.description`),
    image: gameImages[currentGameIndex]
  }

  return (
    <motion.div
      className="w-full max-w-xs lg:max-w-md"
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 1, duration: 0.8, ease: "easeOut" }}
    >
      {/* Glass card wrapper - animates together with content */}
      <motion.div
        key={currentIndex}
        className="bg-white/5 backdrop-blur-md rounded-lg border border-white/10 p-3 space-y-3"
        initial={{ opacity: 0, x: 30, filter: "blur(8px)" }}
        animate={{
          opacity: isVisible ? 1 : 0,
          x: isVisible ? 0 : -30,
          filter: isVisible ? "blur(0px)" : "blur(8px)"
        }}
        transition={{ duration: 0.5, ease: "easeInOut" }}
      >
        {/* Game image card */}
        <div className="rounded-sm overflow-hidden w-full h-40 lg:h-52 border border-white/10">
          <div className="w-full h-full relative">
            <Image
              src={currentGame.image}
              alt={currentGame.title}
              fill
              className="object-cover"
              onError={(e) => {
                e.currentTarget.src = "/placeholder.jpg"
              }}
            />
          </div>
        </div>

        {/* Game info below card */}
        <div className="text-left px-1">
          <h3 className="text-sm font-semibold text-gray-200 mb-1">
            {currentGame.title}
          </h3>
          <p className="text-xs text-gray-500">
            {currentGame.description}
          </p>
        </div>
      </motion.div>
    </motion.div>
  )
}

// Hook to provide shared animation state
export function useHeroAnimation() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    const interval = setInterval(() => {
      setIsVisible(false)
      // Wait for the exit animation to complete before changing the text
      setTimeout(() => {
        setCurrentIndex(prev => prev + 1)
        setIsVisible(true)
      }, 300) // This timeout should be roughly the duration of the exit animation
    }, 3000) // Time each word is displayed

    return () => clearInterval(interval)
  }, [])

  return { currentIndex, isVisible }
}

export function AnimatedHero({ className = "" }: AnimatedHeroProps) {
  const t = useTranslations("homepage.hero")

  return (
    <div className={`relative ${className}`}>
      {/* Main content */}
      <div className="relative z-10 text-left space-y-4 md:space-y-6">
        {/* Main Title */}
        <motion.h1
          className="text-4xl md:text-5xl lg:text-6xl font-bold text-white"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          {t("mainTitle")}
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          className="text-lg md:text-xl text-gray-500 max-w-4xl leading-relaxed pt-4"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.0, duration: 0.8, ease: "easeOut" }}
        >
          {t("subtitle")}
        </motion.p>
      </div>
    </div>
  )
}

// Cycling Text Section - moved to separate section below hero
export function CyclingTextSection({ currentIndex, isVisible }: { currentIndex: number; isVisible: boolean }) {
  const t = useTranslations("homepage.hero")

  const goodieOptions = [
    t("goodieOptions.0"),
    t("goodieOptions.1"),
    t("goodieOptions.2"),
    t("goodieOptions.3"),
    t("goodieOptions.4"),
    t("goodieOptions.5")
  ]

  const nuisanceOptions = [
    t("nuisanceOptions.0"),
    t("nuisanceOptions.1"),
    t("nuisanceOptions.2"),
    t("nuisanceOptions.3"),
    t("nuisanceOptions.4"),
    t("nuisanceOptions.5")
  ]

  return (
    <div className="space-y-6">
      {/* First line - youCreate */}
      <motion.div
        className="text-3xl md:text-4xl lg:text-5xl font-bold text-gray-100"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex flex-col md:flex-row md:items-baseline">
          <span className="whitespace-nowrap">
            {splitText(t("youCreate")).map(({ char, index }) => (
              <AnimatedChar
                key={index}
                char={char}
                index={index}
                delay={0.2}
              />
            ))}
          </span>
          <CyclingText
            options={goodieOptions}
            delay={0.8}
            className="font-bold md:ml-3"
            textColor="text-cyan-400"
            currentIndex={currentIndex}
            isVisible={isVisible}
          />
        </div>
      </motion.div>

      {/* Second line - weHelp */}
      <motion.div
        className="text-2xl md:text-3xl lg:text-4xl font-bold text-gray-100"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ delay: 1.0, duration: 0.5 }}
      >
        <div className="flex flex-col md:flex-row md:items-baseline">
          <span className="whitespace-nowrap">
            {splitText(t("weHelp")).map(({ char, index }) => (
              <AnimatedChar
                key={index}
                char={char}
                index={index}
                delay={1.2}
              />
            ))}
          </span>
          <CyclingText
            options={nuisanceOptions}
            delay={2.0}
            className="font-bold md:ml-3"
            textColor="text-gray-400"
            currentIndex={currentIndex}
            isVisible={isVisible}
          />
        </div>
      </motion.div>
    </div>
  )
}

export { GameGallery }
export default AnimatedHero;
