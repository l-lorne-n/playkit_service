// Backward-compatible proxy for /api/device-auth/refresh
// Unity SDK calls this endpoint; canonical handler is at /api/auth/refresh
export { OPTIONS, POST } from "@/app/api/auth/refresh/route"
