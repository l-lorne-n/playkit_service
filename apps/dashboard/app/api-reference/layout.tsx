import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'API Reference - PlayKit.ai',
  description: 'Comprehensive AI API documentation for chat completion, image generation, audio transcription, and structured object generation.',
}

export default function ApiReferenceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
