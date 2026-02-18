"use client"

import { motion, useScroll, useTransform } from "framer-motion"
import { SignedIn, SignedOut, SignInButton, useUser } from "@clerk/nextjs"
import { Button } from "@playkit/ui/button"
import {
  ShieldIcon,
  ZapIcon,
  GamepadIcon,
  BrainIcon,
  CodeIcon,
  GlobeIcon,
  LockIcon,
  LayoutDashboardIcon,
  ArrowRightIcon,
  BookOpenIcon,
  TerminalIcon,
  CpuIcon,
  UserCheckIcon,
  WalletIcon,
  CloudIcon
} from "lucide-react"
import { HomepageHeader } from "@/components/homepage-header"
import { AnimatedHero, GameGallery, CyclingTextSection, useHeroAnimation } from "@/components/animated-hero"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import { useEffect, useState, Suspense, useRef } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { EduEmailDetector } from "@/components/edu-email-detector"
import { ModelIcon } from "@/components/model-icon"
import { useTranslations } from "next-intl"

import dynamic from 'next/dynamic'

const HeroGameBackground = dynamic(() => import('@/components/hero-game-background'), { 
  ssr: false,
  loading: () => <div className="w-full h-full bg-black" />
})

// --- Helper Components ---

// Client-side component for dashboard button
function DashboardButton() {
  const { user } = useUser()
  const [canAccess, setCanAccess] = useState(false)
  const [loading, setLoading] = useState(true)
  const t = useTranslations("homepage")

  useEffect(() => {
    if (user) {
      const role = user.publicMetadata?.role as string | undefined
      setCanAccess(!!role)
    }
    setLoading(false)
  }, [user])

  if (loading) {
    return (
      <Button size="lg" className="font-pixel text-lg h-14 px-8 bg-cyan-950/30 text-cyan-400 border border-cyan-900/50 animate-pulse rounded-none">
        {t("header.loading")}
      </Button>
    )
  }

  if (canAccess) {
    return (
      <Link href="/dashboard">
        <ErrorBoundary name="DashboardAccessButton">
          <Button size="lg" className="font-pixel text-lg h-14 px-8 bg-cyan-600 hover:bg-cyan-500 text-black border-b-4 border-cyan-800 hover:border-cyan-700 active:border-b-0 active:translate-y-1 transition-all rounded-none">
            {t("cta.enterConsole")}
          </Button>
        </ErrorBoundary>
      </Link>
    )
  } else {
    return (
      <Link href="/apply-developer">
        <ErrorBoundary name="ApplyDeveloperCTA">
          <Button size="lg" className="font-pixel text-lg h-14 px-8 bg-purple-600 hover:bg-purple-500 text-white border-b-4 border-purple-800 hover:border-purple-700 active:border-b-0 active:translate-y-1 transition-all rounded-none">
            {t("header.becomeDeveloper")}
          </Button>
        </ErrorBoundary>
      </Link>
    )
  }
}

function InvitationCodeDetector() {
  const searchParams = useSearchParams()
  const { user } = useUser()
  
  useEffect(() => {
    const invitationCode = searchParams.get('code') || searchParams.get('invitation_code')
    
    if (invitationCode) {
      if (user) {
        window.location.href = `/apply-developer?code=${encodeURIComponent(invitationCode)}`
      } else {
        window.location.href = `/invitationRegister?code=${encodeURIComponent(invitationCode)}`
      }
    }
  }, [searchParams, user])

  return null
}

// --- Styled Components ---

const PixelCard = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`relative group bg-black border border-gray-800 hover:border-cyan-500/50 transition-colors duration-300 ${className}`}>
    {/* Corner accents */}
    <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-gray-700 group-hover:border-cyan-500 transition-colors" />
    <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-gray-700 group-hover:border-cyan-500 transition-colors" />
    <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-gray-700 group-hover:border-cyan-500 transition-colors" />
    <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-gray-700 group-hover:border-cyan-500 transition-colors" />
    
    {children}
  </div>
)

const GlitchText = ({ text }: { text: string }) => {
  return (
    <span className="relative inline-block group">
      <span className="relative z-10">{text}</span>
      <span className="absolute top-0 left-0 -z-10 w-full h-full text-red-500 opacity-0 group-hover:opacity-70 group-hover:translate-x-[2px] transition-all duration-75 select-none">{text}</span>
      <span className="absolute top-0 left-0 -z-10 w-full h-full text-cyan-500 opacity-0 group-hover:opacity-70 group-hover:-translate-x-[2px] transition-all duration-75 select-none">{text}</span>
    </span>
  )
}

// --- Sections ---

function EcosystemLogos() {
  const t = useTranslations("homepage.ecosystem")

  const providers = [
    { name: "OpenAI", provider: "openai" },
    { name: "Anthropic", provider: "anthropic" },
    { name: "Google Gemini", provider: "google" },
    { name: "DeepSeek", provider: "deepseek" },
    { name: "Flux", provider: "flux" },
  ]

  const engines = [
    { name: "Unity", src: "/Unity_logo.svg" },
    { name: "Unreal Engine", src: "/UE-Icon-2023-Black.svg" },
    { name: "Godot", src: "/Godot_icon.svg" },
  ]

  return (
    <div className="py-16 border-y border-gray-900 bg-black/50 backdrop-blur relative overflow-hidden">
      {/* Scanline overlay */}
      <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.5)_50%)] bg-[length:100%_4px] opacity-20"></div>

      <div className="container mx-auto px-4 relative z-10">
        <p className="text-center font-pixel text-gray-500 text-lg mb-12 tracking-widest">
          {t("tagline")}
        </p>
        <div className="flex flex-wrap justify-center items-center gap-12 md:gap-20">
          {engines.map((engine) => (
            <div key={engine.name} className="relative h-8 w-24 md:h-10 md:w-32 opacity-50 hover:opacity-100 transition-all duration-300 grayscale hover:grayscale-0 hover:scale-110 hover:drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">
              <Image
                src={engine.src}
                alt={engine.name}
                fill
                className="object-contain invert" // Invert because logos might be dark
              />
            </div>
          ))}
          
          <div className="hidden md:block w-px h-12 bg-gray-800" />

          <div className="flex gap-8 md:gap-12 items-center">
            {providers.map((p) => (
              <div key={p.name} className="flex flex-col items-center gap-2 opacity-50 hover:opacity-100 transition-all duration-300 grayscale hover:grayscale-0 hover:scale-110 hover:drop-shadow-[0_0_8px_rgba(0,255,255,0.5)]">
                <div className="h-8 w-8 md:h-9 md:w-9 relative invert brightness-200">
                   <ModelIcon provider={p.provider} className="w-full h-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function CodeShowcase() {
  return (
    <div className="bg-[#050505] border border-gray-800 shadow-2xl font-mono text-sm my-8 relative overflow-hidden group">
      {/* IDE Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-[#111] border-b border-gray-800">
        <div className="flex space-x-2">
          <div className="w-2 h-2 bg-gray-600" />
          <div className="w-2 h-2 bg-gray-600" />
          <div className="w-2 h-2 bg-gray-600" />
        </div>
        <div className="font-pixel text-gray-500 text-xs">Wizard.cs</div>
        <div className="w-10"></div>
      </div>
      
      {/* Code Content */}
      <div className="p-6 overflow-x-auto relative">
        <pre className="text-gray-400 leading-relaxed tab-4 text-xs md:text-sm font-mono whitespace-pre-wrap">
          <code>
            <span className="text-purple-400">using</span> PlayKit_SDK;{'\n\n'}

            <span className="text-purple-400">public class</span> <span className="text-yellow-400">WizardNPC</span> : <span className="text-green-400">MonoBehaviour</span>{'\n'}
            {'{'}{'\n'}
            {'    '}[<span className="text-green-400">SerializeField</span>] <span className="text-purple-400">private</span> PlayKit_NPCClient _npc;{'\n\n'}

            {'    '}<span className="text-purple-400">void</span> Start() =&gt; _npc.OnActionTriggered += OnAction;{'\n\n'}

            {'    '}<span className="text-purple-400">public async void</span> OnPlayerSpeak(<span className="text-purple-400">string</span> message){'\n'}
            {'    '}{'{'}{'\n'}
            {'        '}<span className="text-purple-400">string</span> response = <span className="text-purple-400">await</span> _npc.Talk(message);{'\n'}
            {'        '}DialogueUI.Show(response);{'\n'}
            {'    '}{'}'}{'\n\n'}

            {'    '}<span className="text-purple-400">void</span> OnAction(<span className="text-yellow-400">NpcActionCallArgs</span> args){'\n'}
            {'    '}{'{'}{'\n'}
            {'        '}<span className="text-purple-400">if</span> (args.ActionName == <span className="text-green-400">&quot;OpenShop&quot;</span>) ShopUI.Show();{'\n'}
            {'        '}<span className="text-purple-400">if</span> (args.ActionName == <span className="text-green-400">&quot;Attack&quot;</span>) Combat.StartBattle();{'\n'}
            {'    '}{'}'}{'\n'}
            {'}'}
          </code>
        </pre>
      </div>
      
      {/* Animated Scanline */}
      <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-transparent via-cyan-900/5 to-transparent opacity-0 group-hover:opacity-100 bg-[length:100%_200%] animate-scanline pointer-events-none mix-blend-screen" />
    </div>
  )
}

function FeaturesGrid() {
  const t = useTranslations("homepage.features")

  const features = [
    {
      icon: <GamepadIcon className="h-6 w-6" />,
      titleKey: "sdk",
    },
    {
      icon: <UserCheckIcon className="h-6 w-6" />,
      titleKey: "autoAuth",
    },
    {
      icon: <BrainIcon className="h-6 w-6" />,
      titleKey: "aiModels",
    },
    {
      icon: <WalletIcon className="h-6 w-6" />,
      titleKey: "noPrepay",
    },
    {
      icon: <ShieldIcon className="h-6 w-6" />,
      titleKey: "security",
    },
    {
      icon: <CpuIcon className="h-6 w-6" />,
      titleKey: "edgeAi",
    }
  ]

  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
      {features.map((feature, index) => (
        <PixelCard key={index} className="p-6">
          <div className="mb-4 p-3 bg-gray-900 w-fit border border-gray-700 text-cyan-500">
            {feature.icon}
          </div>
          <h3 className="font-pixel text-xl text-gray-200 mb-3 tracking-wide">{t(`${feature.titleKey}.title`)}</h3>
          <p className="text-sm font-sans text-gray-500 leading-relaxed">
            {t(`${feature.titleKey}.description`)}
          </p>
        </PixelCard>
      ))}
    </div>
  )
}

function Footer() {
  const t = useTranslations("homepage.footer")

  return (
    <footer className="bg-black border-t border-gray-900 py-12 mt-24 font-sans text-sm">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-4 gap-8 mb-8">
          <div className="col-span-2">
            <div className="flex items-center mb-4">
              <Image src="/logo-full-white.png" alt="PlayKit.ai" width={180} height={40} className="h-8 w-auto" />
            </div>
            <p className="text-gray-600 max-w-sm">
              {t("tagline")}
            </p>
          </div>
          <div>
            <h4 className="font-pixel text-gray-400 mb-4 uppercase">{t("resources")}</h4>
            <ul className="space-y-2 text-gray-600">
              <li><Link href="https://docs.playkit.ai" className="hover:text-cyan-400 transition-colors">{t("documentation")}</Link></li>
              <li><Link href="/api-reference" className="hover:text-cyan-400 transition-colors">{t("apiReference")}</Link></li>
              <li><Link href="/dashboard" className="hover:text-cyan-400 transition-colors">{t("sdkDownload")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-900 pt-8 flex justify-between text-gray-700">
          <p>{t("copyright")}</p>
        </div>
      </div>
    </footer>
  )
}

// --- Main Page ---

export function NewHomepage() {
  // Use shared animation state
  const { currentIndex, isVisible } = useHeroAnimation();
  const { scrollY } = useScroll();
  const y1 = useTransform(scrollY, [0, 500], [0, 100]);
  const y2 = useTransform(scrollY, [0, 500], [0, -100]);

  const t = useTranslations("homepage")

  const integrationFeatures = [
    t("integration.features.0"),
    t("integration.features.1"),
    t("integration.features.2"),
    t("integration.features.3")
  ]

  return (
    <ErrorBoundary name="NewHomepage">
      <Suspense fallback={null}>
        <InvitationCodeDetector />
      </Suspense>
      <EduEmailDetector />

      <div className="min-h-screen bg-[#050505] text-gray-300 overflow-hidden selection:bg-cyan-900 selection:text-cyan-100 relative">
        {/* GLOBAL BACKGROUND GRID */}
        <div className="fixed inset-0 z-0 pointer-events-none bg-dot-matrix opacity-20" />

        <HomepageHeader />

        {/* Hero Section */}
        <section className="relative h-[75vh] w-full overflow-hidden bg-black">
          <HeroGameBackground />

          <div className="relative z-10 container mx-auto h-full flex flex-col justify-center pt-20 pb-16 px-4 pointer-events-none">
            <div className="pointer-events-auto max-w-4xl space-y-8">
              <ErrorBoundary name="AnimatedHero-Main">
                <AnimatedHero />
              </ErrorBoundary>

              <div className="flex flex-col sm:flex-row gap-4 justify-start pt-4">
                <SignedOut>
                  <SignInButton>
                    <Button size="lg" className="font-pixel text-lg h-14 px-10 bg-cyan-600 hover:bg-cyan-500 text-black border-b-4 border-cyan-800 hover:border-cyan-700 active:border-b-0 active:translate-y-1 transition-all rounded-none">
                      {t("cta.startBuilding")}
                    </Button>
                  </SignInButton>
                </SignedOut>
                <SignedIn>
                  <DashboardButton />
                </SignedIn>

                <Link href="https://docs.playkit.ai" target="_blank">
                  <Button size="lg" className="font-pixel text-lg h-14 px-8 bg-gray-700 hover:bg-gray-600 text-gray-100 border-b-4 border-gray-800 hover:border-gray-700 active:border-b-0 active:translate-y-1 transition-all rounded-none">
                    {t("cta.readDocs")}
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Cycling Text Section */}
        <section className="bg-[#0a0a0a] py-16 md:py-24 border-y border-gray-900 relative z-10">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl">
              <ErrorBoundary name="CyclingTextSection-Main">
                <CyclingTextSection currentIndex={currentIndex} isVisible={isVisible} />
              </ErrorBoundary>

              <ErrorBoundary name="GameGallery-Main">
                <div className="flex justify-start mt-8">
                  <GameGallery currentIndex={currentIndex} isVisible={isVisible} />
                </div>
              </ErrorBoundary>
            </div>
          </div>
        </section>

        {/* Ecosystem Strip */}
        <EcosystemLogos />

        {/* Feature Grid */}
        <section className="container mx-auto px-4 py-24 relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-pixel text-white mb-4 tracking-wider">
              {t("features.title")}
            </h2>
            <p className="text-gray-500 font-sans max-w-2xl mx-auto">
              {t("features.subtitle")}
            </p>
          </div>

          <FeaturesGrid />
        </section>

        {/* Integration Showcase */}
        <section className="bg-[#0a0a0a] py-24 border-y border-gray-900 relative z-10">
          <div className="container mx-auto px-4">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              <div>
                <div className="inline-flex items-center px-3 py-1 border border-purple-900/50 bg-purple-900/10 text-purple-400 font-mono text-xs mb-6">
                  <CodeIcon className="mr-2 h-3 w-3" />
                  {t("integration.badge")}
                </div>
                <h2 className="text-3xl md:text-4xl font-pixel text-white mb-6 leading-tight">
                  {t("integration.title1")}<br/>
                  {t("integration.title2")}
                </h2>
                <p className="text-lg font-sans text-gray-500 mb-8 leading-relaxed">
                  {t("integration.description")}
                </p>
                <ul className="space-y-4 font-mono text-sm">
                  {integrationFeatures.map((item, i) => (
                    <li key={i} className="flex items-center text-gray-400">
                      <span className="mr-3 text-cyan-500 text-xs">&gt;</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="relative">
                 <CodeShowcase />
              </div>
            </div>
          </div>
        </section>

        {/* Call to Action */}
        <section className="container mx-auto px-4 py-24 text-center relative z-10">
          <div className="max-w-4xl mx-auto bg-black border border-gray-800 p-12 relative overflow-hidden">
            {/* Background Grid in Card */}
            <div className="absolute inset-0 bg-dot-matrix opacity-10 pointer-events-none" />

            <h2 className="text-3xl md:text-5xl font-pixel text-white mb-8 relative z-10">
              {t("callToAction.title")}
            </h2>
            <p className="text-gray-500 font-sans text-lg mb-10 relative z-10 max-w-2xl mx-auto">
              {t("callToAction.description")}
            </p>
            <div className="relative z-10">
               <SignedOut>
                <SignInButton>
                  <Button size="lg" className="font-pixel text-lg h-14 px-12 bg-white hover:bg-gray-200 text-black border-b-4 border-gray-400 hover:border-gray-300 active:border-b-0 active:translate-y-1 transition-all rounded-none">
                    {t("cta.registerNow")}
                  </Button>
                </SignInButton>
              </SignedOut>
              <SignedIn>
                <DashboardButton />
              </SignedIn>
            </div>
          </div>
        </section>

        <Footer />
      </div>
    </ErrorBoundary>
  )
}