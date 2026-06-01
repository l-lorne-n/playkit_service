import { permanentRedirect } from 'next/navigation'

// The API reference now lives in the documentation site (docs.playkit.ai),
// which keeps each app within its own scope. This route is kept as a
// permanent redirect so existing bookmarks and inbound links don't break.
const DOCS_URL = 'https://docs.playkit.ai'

export default async function ApiReferenceRedirect({
  searchParams,
}: {
  searchParams: Promise<{ language?: string }>
}) {
  const { language } = await searchParams
  const lang = language === 'zh' ? 'zh' : 'en'
  permanentRedirect(`${DOCS_URL}/${lang}/api-reference`)
}
