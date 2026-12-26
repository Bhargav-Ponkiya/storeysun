import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page is built by Vite. The API runs in Wrangler, on its own port during development.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8790' } },
  build: { chunkSizeWarningLimit: 1200 },
});
