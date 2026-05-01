import 'dotenv/config'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { FIGMA_ACCESS_TOKEN } from './config/figma'

void FIGMA_ACCESS_TOKEN

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
