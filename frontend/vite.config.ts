import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { SITE_TAB_TITLE } from './src/siteTitle.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      // index.html can't import TS, so fill its static <title> from the
      // shared constant to keep the site name defined in one place.
      name: 'site-title',
      transformIndexHtml: (html) => html.replace('%SITE_TAB_TITLE%', SITE_TAB_TITLE),
    },
  ],
})
