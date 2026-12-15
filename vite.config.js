import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base: './' にしておくと、どのホスティングのサブパスでも動く
export default defineConfig({
  plugins: [react()],
  base: './',
})
