import type {
  ModerationProvider,
  ModerationResponse,
  ModerationResult,
  ModerationCategories,
  ModerationCategoryScores,
} from '../types'

const VVEAI_ENDPOINT = 'https://api.vveai.com/v1/moderations'
const VVEAI_MODEL = 'gi-semantic-moderation'

// VVEAI response types
interface VVEAICategories {
  politic: boolean
  porn: boolean
  insult: boolean
  violence: boolean
}

interface VVEAICategoryScores {
  politic: number
  porn: number
  insult: number
  violence: number
}

interface VVEAIResult {
  flagged: boolean
  categories: VVEAICategories
  category_scores: VVEAICategoryScores
}

interface VVEAIResponse {
  id: string
  model: string
  results: VVEAIResult[]
}

// Map VVEAI categories to standardized categories
function mapCategories(vveaiCategories: VVEAICategories): ModerationCategories {
  return {
    illicit: vveaiCategories.politic,
    sexual: vveaiCategories.porn,
    hate: vveaiCategories.insult,
    violence: vveaiCategories.violence,
  }
}

function mapCategoryScores(vveaiScores: VVEAICategoryScores): ModerationCategoryScores {
  return {
    illicit: vveaiScores.politic,
    sexual: vveaiScores.porn,
    hate: vveaiScores.insult,
    violence: vveaiScores.violence,
  }
}

function mapResult(vveaiResult: VVEAIResult): ModerationResult {
  return {
    flagged: vveaiResult.flagged,
    categories: mapCategories(vveaiResult.categories),
    category_scores: mapCategoryScores(vveaiResult.category_scores),
  }
}

export class VVEAIProvider implements ModerationProvider {
  name = 'vveai'
  private apiKey: string

  constructor() {
    const apiKey = process.env.VVEAI_MODERATION_API_KEY
    if (!apiKey) {
      throw new Error('VVEAI_MODERATION_API_KEY environment variable is not set')
    }
    this.apiKey = apiKey
  }

  async moderateText(input: string): Promise<ModerationResponse> {
    const response = await fetch(VVEAI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: VVEAI_MODEL,
        input,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`VVEAI API error: ${response.status} - ${errorText}`)
    }

    const vveaiResponse: VVEAIResponse = await response.json()

    return {
      id: vveaiResponse.id,
      results: vveaiResponse.results.map(mapResult),
    }
  }
}
