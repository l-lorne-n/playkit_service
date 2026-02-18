import { getProvider } from './providers'
import type { ModerationResponse, ModerateTextOptions } from './types'

/**
 * Moderate text content using the specified provider
 * @param input - The text to moderate
 * @param options - Optional configuration (provider selection)
 * @returns ModerationResponse with flagged status and category scores
 *
 * @example
 * ```typescript
 * import { moderateText } from '@/lib/moderation'
 *
 * const result = await moderateText('some user input')
 * if (result.results[0].flagged) {
 *   // Content was flagged
 * }
 * ```
 */
export async function moderateText(
  input: string,
  options?: ModerateTextOptions
): Promise<ModerationResponse> {
  const provider = getProvider(options?.provider)
  return provider.moderateText(input)
}

// Re-export types for convenience
export type {
  ModerationResponse,
  ModerationResult,
  ModerationCategories,
  ModerationCategoryScores,
  ModerationProvider,
  ModerateTextOptions,
} from './types'
