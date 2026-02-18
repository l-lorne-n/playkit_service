import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import yaml from 'js-yaml'
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const format = searchParams.get('format') || 'json'
    const language = searchParams.get('language') || 'en'

    // Validate language
    const validLanguages = ['en', 'cn']
    const lang = validLanguages.includes(language) ? language : 'en'

    // Read the YAML file
    const yamlPath = path.join(process.cwd(), 'public', `openapi-${lang}.yaml`)
    const yamlContent = fs.readFileSync(yamlPath, 'utf8')

    if (format === 'yaml') {
      return new NextResponse(yamlContent, {
        headers: {
          'Content-Type': 'application/x-yaml',
          'Content-Disposition': `attachment; filename="openapi-${lang}.yaml"`
        }
      })
    }

    // Convert YAML to JSON
    const jsonContent = yaml.load(yamlContent)

    return NextResponse.json(jsonContent, {
      headers: {
        'Content-Disposition': `attachment; filename="openapi-${lang}.json"`
      }
    })
  } catch (error) {
    console.error('Error reading OpenAPI spec:', error)
    await captureApiError(error, "/api/openapi", "GET")
    return NextResponse.json(
      { error: 'Failed to load OpenAPI specification' },
      { status: 500 }
    )
  }
}
