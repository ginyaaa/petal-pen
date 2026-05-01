import dotenv from 'dotenv'

dotenv.config()

const token = process.env.FIGMA_ACCESS_TOKEN?.trim()

if (!token) {
  throw new Error(
    'Missing FIGMA_ACCESS_TOKEN. Add FIGMA_ACCESS_TOKEN to your .env file before starting.',
  )
}

export const FIGMA_ACCESS_TOKEN = token
