import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Production build is served from https://<user>.github.io/radio-guessr/
  base: command === 'build' ? '/radio-guessr/' : '/',
}))
