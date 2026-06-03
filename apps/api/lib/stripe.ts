import Stripe from "stripe"
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js"

// Server-side Stripe instance - 延迟初始化
let stripeInstance: Stripe | null = null

export const getStripeInstance = (): Stripe => {
  if (!stripeInstance) {
    const apiKey = process.env.STRIPE_SECRET_KEY
    if (!apiKey) {
      throw new Error("STRIPE_SECRET_KEY is not set in environment variables")
    }
    stripeInstance = new Stripe(apiKey, {
      apiVersion: "2026-05-27.dahlia" as any,
    })
  }
  return stripeInstance
}

// Client-side Stripe instance - 延迟初始化，只在客户端加载
let stripePromise: Promise<StripeJs | null> | null = null
export const getStripe = () => {
  if (!stripePromise && typeof window !== 'undefined') {
    stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!)
  }
  return stripePromise
}

// 【已弃用】旧的Credit packages配置，仅保留用于向后兼容
// 请使用 lib/currency-config.ts 中的 CURRENCY_CONFIGS
// Deprecated: Use CURRENCY_CONFIGS from lib/currency-config.ts instead
export const CREDIT_PACKAGES = [
  {
    id: "credits_10",
    name: "$10",
    credits: 10,
    price: 1000, // $10.00 in cents
    description: "",
  },
  {
    id: "credits_30",
    name: "$30",
    credits: 30,
    price: 3000, // $30.00 in cents
    description: "",
  },
  {
    id: "credits_60",
    name: "$60",
    credits: 60,
    price: 6000, // $60.00 in cents
    description: "",
  },
  {
    id: "credits_100",
    name: "$100",
    credits: 100,
    price: 10000, // $100.00 in cents
    description: "",
    popular: true,
  },
  {
    id: "credits_250",
    name: "$250",
    credits: 250,
    price: 25000, // $250.00 in cents
    description: "",
  },
  {
    id: "credits_500",
    name: "$500",
    credits: 500,
    price: 50000, // $500.00 in cents
    description: "",
  },
]
