import type { APIRoute } from 'astro';
import { loadCatalog } from '../lib/catalog.mjs';
import { exploitStatus } from '../lib/presentation';
import { advisoryPath, productPath, productSlug, sitePath } from '../lib/urls';

export const GET: APIRoute = ({ site }) => {
  const advisories = process.env.SITE_NOINDEX === '1' ? [] : loadCatalog().filter((item) => !item.noindex);
  const listed = advisories.filter((item) => item.listed);

  const kevLatest = listed
    .filter((item) => exploitStatus(item) === 'confirmed')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0]?.updatedAt ?? null;

  const productLastmod = new Map<string, { path: string; lastmod: string }>();
  for (const item of listed) {
    const slug = productSlug(item.product);
    const existing = productLastmod.get(slug);
    if (!existing || Date.parse(item.updatedAt) > Date.parse(existing.lastmod)) {
      productLastmod.set(slug, { path: productPath(item.product), lastmod: item.updatedAt });
    }
  }

  const staticUrls = advisories.length
    ? [
        { path: sitePath(), lastmod: null },
        { path: sitePath('kev/'), lastmod: kevLatest },
        { path: sitePath('products/'), lastmod: null },
        { path: sitePath('about/'), lastmod: null },
        { path: sitePath('terms/'), lastmod: null },
      ]
    : [];
  const productUrls = [...productLastmod.values()];
  const advisoryUrls = advisories.map((item) => ({
    path: advisoryPath(item.id),
    lastmod: item.updatedAt,
  }));

  const entries = [...staticUrls, ...productUrls, ...advisoryUrls].map(({ path, lastmod }) => {
    const loc = `<loc>${new URL(path, site)}</loc>`;
    const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : '';
    return `<url>${loc}${mod}</url>`;
  }).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
