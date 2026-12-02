import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative asset paths: the app works at a domain root or a sub-path (GitHub Pages).
  base: './',
  plugins: [react()],
});
