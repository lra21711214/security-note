import { defineConfig } from 'astro/config';

const site = process.env.SITE_ORIGIN || 'http://localhost:4321';
if (new URL(site).origin !== site) {
  throw new Error('SITE_ORIGIN must be an origin without a path or trailing slash');
}
const base = process.env.SITE_BASE || '/';
if (!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/.test(base)) {
  throw new Error('SITE_BASE must be a path such as / or /vulnerability-advisories-lab');
}

export default defineConfig({
  site,
  base,
  output: 'static',
  build: { inlineStylesheets: 'never' },
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
