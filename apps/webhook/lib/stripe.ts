import Stripe from "stripe"

// Server-side Stripe instance - lazy initialization
let stripeInstance: Stripe | null = null

export const getStripeInstance = (): Stripe => {
  if (!stripeInstance) {
    const apiKey = process.env.STRIPE_SECRET_KEY
    if (!apiKey) {
      throw new Error("STRIPE_SECRET_KEY is not set in environment variables")
    }
    stripeInstance = new Stripe(apiKey, {
      apiVersion: "2025-07-30.basil" as any,
    })
  }
  return stripeInstance
}
