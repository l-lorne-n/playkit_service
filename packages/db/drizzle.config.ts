import { defineConfig } from 'drizzle-kit'
import * as dotenv from 'dotenv'

// Load environment variables from .env file
dotenv.config({ path: '../../.env' })

export default defineConfig({
  // Schema location
  schema: './src/schema/schema.ts',

  // Output directory for migrations
  out: './migrations',

  // Database driver
  dialect: 'postgresql',

  // Database connection
  dbCredentials: {
    url: process.env.DATABASE_URL || '',
  },

  // Verbose logging
  verbose: true,

  // Strict mode
  strict: true,
})
