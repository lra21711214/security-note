import type { APIRoute } from 'astro';
import { sitePath } from '../lib/urls';

export const GET: APIRoute = ({ site }) => {
  const noindex = process.env.SITE_NOINDEX === '1';
  const lines = noindex
    ? ['User-agent: *', 'Disallow: /']
    : [
        'User-agent: *',
        'Allow: /',
        ...(site ? [`Sitemap: ${new URL(sitePath('sitemap.xml'), site).href}`] : []),
      ];
  return new Response(`${lines.join('\n')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
