// @ts-check

import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';
import { istPremiumLektion } from './src/lib/premium/katalog.js';

const publicPages = new Set([
  '/',
  '/lernen/',
  '/praxis/',
  '/premium/',
  '/impressum/',
  '/datenschutz/',
  '/agb/',
  '/widerruf/',
  '/medizinischer-hinweis/',
]);

export default defineConfig({
  site: 'https://www.praxismfa.de',
  adapter: vercel(),
  integrations: [
    sitemap({
      filter: (page) => {
        const pathname =
          new URL(page).pathname.replace(/[/]+$/, '') + '/';

        if (istPremiumLektion(pathname)) {
          return false;
        }

        return publicPages.has(pathname)
          || pathname.startsWith('/lernen/');
      },
    }),
  ],
});
