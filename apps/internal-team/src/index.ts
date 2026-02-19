import { Hono } from "hono"
import type { Context } from "hono"
import { sentryReforward } from "./routes/sentry-reforward.js"

const app = new Hono()

app.get("/", (c: Context) => c.redirect("https://playkit.ai"))

app.post("/api/sentry-webhook-reforward", sentryReforward)

export default app
