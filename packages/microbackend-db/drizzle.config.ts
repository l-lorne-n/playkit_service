import { defineConfig } from 'drizzle-kit'
import * as dotenv from 'dotenv'

// Load environment variables from .env file
dotenv.config({ path: '../../.env' })

export default defineConfig({
  // Schema location
  schema: './src/schema/schema.ts',

  // Output directory for migrations
  out: './drizzle',

  // Database driver
  dialect: 'postgresql',

  // Database connection — separate microbackend database
  dbCredentials: {
    url: process.env.MICROBACKEND_DATABASE_URL || '',
  },

  // Verbose logging
  verbose: true,

  // Strict mode
  strict: true,
})
