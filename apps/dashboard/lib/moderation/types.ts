// Standardized moderation categories (output format)
export interface ModerationCategories {
  illicit: boolean
  sexual: boolean
  hate: boolean
  violence: boolean
}

export interface ModerationCategoryScores {
  illicit: number
  sexual: number
  hate: number
  violence: number
}

export interface ModerationResult {
  flagged: boolean // Pass-through from provider
  categories: ModerationCategories
  category_scores: ModerationCategoryScores
}

export interface ModerationResponse {
  id: string
  results: ModerationResult[]
}

// Provider interface for implementing different moderation providers
export interface ModerationProvider {
  name: string
  moderateText(input: string): Promise<ModerationResponse>
  // Future: moderateImage(input: string | Buffer): Promise<ModerationResponse>
}

// Options for moderateText function
export interface ModerateTextOptions {
  provider?: string // Default: 'vveai'
}
