import Stripe from "stripe"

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
