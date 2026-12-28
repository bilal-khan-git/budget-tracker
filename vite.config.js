import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Always use the same address, because Chrome ties saved data to it.
  server: { port: 5173, strictPort: true },
})