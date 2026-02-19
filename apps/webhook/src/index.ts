import { Hono } from "hono"
import { stripeWebhook } from "./routes/stripe.js"
import { clerkWebhook, clerkHealthCheck } from "./routes/clerk.js"

const app = new Hono()

app.get("/", (c) => c.redirect("https://playkit.ai"))

// Stripe webhook
app.post("/api/stripe/webhook", stripeWebhook)

// Clerk webhook
app.post("/api/clerk", clerkWebhook)
app.get("/api/clerk", clerkHealthCheck)

export default app
