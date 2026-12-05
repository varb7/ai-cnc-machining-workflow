import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // the backend runs separately on :8000; the browser only ever talks to Vite
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
