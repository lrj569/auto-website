import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { siteUrl } from './website-config.js';
import { publicStructuredDataOrigin } from './src/lib/site-structured-data.mjs';

try {
  process.loadEnvFile('.env');
} catch {
  // Deployment providers inject environment variables directly.
}

if (process.env.VERCEL_ENV === 'production' && !publicStructuredDataOrigin(siteUrl)) {
  throw new Error('Set the official HTTPS canonicalUrl before a production build.');
}

export default defineConfig({
  site: siteUrl || undefined,
  output: 'server',
  build: { inlineStylesheets: 'auto' },
  server: { port: 3000 },
  devToolbar: { enabled: false },
  adapter: vercel({ middlewareMode: 'server' }),
  integrations: [react()],
  vite: {
    // Profile loads this dependency on navigation, after the initial page scan.
    optimizeDeps: {
      include: ['@radix-ui/react-icons'],
    },
    ssr: {
      noExternal: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
  },
});
