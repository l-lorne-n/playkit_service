import type { Metadata } from "next"
import ClientPage from "./ClientPage"

export const metadata: Metadata = {
  title: "PlayKit.ai: AI Infra for Games",
  description: "The AI infrastructure platform for game developers. Easy SDKs, curated models, zero upfront costs.",
}

export default function HomePage() {
  return <ClientPage />
}
