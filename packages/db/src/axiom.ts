// Axiom client for structured log ingestion and querying
import { Axiom } from "@axiomhq/js"

const AXIOM_GAME_LOGS_TOKEN = process.env.AXIOM_GAME_LOGS_TOKEN
const AXIOM_GAME_LOGS_DATASET = process.env.AXIOM_GAME_LOGS_DATASET

let _axiom: Axiom | null = null

function getAxiom(): Axiom {
  if (!_axiom) {
    if (!AXIOM_GAME_LOGS_TOKEN) {
      throw new Error("AXIOM_GAME_LOGS_TOKEN is not configured")
    }
    _axiom = new Axiom({ token: AXIOM_GAME_LOGS_TOKEN })
  }
  return _axiom
}

export function isAxiomConfigured(): boolean {
  return Boolean(AXIOM_GAME_LOGS_TOKEN && AXIOM_GAME_LOGS_DATASET)
}

export function getDataset(): string {
  if (!AXIOM_GAME_LOGS_DATASET) {
    throw new Error("AXIOM_GAME_LOGS_DATASET is not configured")
  }
  return AXIOM_GAME_LOGS_DATASET
}

/**
 * Ingest events into Axiom
 */
export async function ingestEvents(events: Record<string, unknown>[]): Promise<void> {
  const axiom = getAxiom()
  axiom.ingest(getDataset(), events)
  await axiom.flush()
}

/**
 * Query logs from Axiom using APL
 */
export async function queryAxiom(apl: string): Promise<AxiomQueryResult> {
  const axiom = getAxiom()
  const result = await axiom.query(apl)
  return result as AxiomQueryResult
}

/**
 * Axiom query result types (simplified for our use case)
 */
export interface AxiomQueryResult {
  matches?: AxiomMatch[]
  status: {
    rowsMatched: number
    rowsExamined: number
  }
}

export interface AxiomMatch {
  _time: string
  data: Record<string, unknown>
  [key: string]: unknown
}
