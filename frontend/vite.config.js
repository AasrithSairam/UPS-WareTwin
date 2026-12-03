import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WT_PORT) || 5180,
    host: true,
    proxy: { '/api': process.env.WT_API || 'http://localhost:8080' },
  },
})
