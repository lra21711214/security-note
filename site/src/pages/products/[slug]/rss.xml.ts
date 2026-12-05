import type { APIRoute } from 'astro';
import { loadCatalog } from '../../../lib/catalog.mjs';
import { siteName } from '../../../lib/presentation';
import { renderRssFeed } from '../../../lib/rss';
import { productPath, productSlug, sitePath } from '../../../lib/urls';

export function getStaticPaths() {
  const listed = loadCatalog().filter((item) => item.listed);
  const bySlug = new Map<string, { slug: string; productName: string; items: typeof listed }>();
  for (const item of listed) {
    const slug = productSlug(item.product);
    const existing = bySlug.get(slug);
    if (existing) {
      existing.items.push(item);
    } else {
      bySlug.set(slug, { slug, productName: item.product, items: [item] });
    }
  }
  return [...bySlug.values()].map((entry) => ({
    params: { slug: entry.slug },
    props: { slug: entry.slug, productName: entry.productName, items: entry.items },
  }));
}

export const GET: APIRoute = ({ site, props }) => {
  const { slug, productName, items } = props as {
    slug: string;
    productName: string;
    items: ReturnType<typeof loadCatalog>;
  };
  const origin = site ?? new URL('http://localhost:4321');
  const advisories = items.filter((item) => item.listed && !item.demo);
  return renderRssFeed({
    title: `${siteName} — ${productName}`,
    description: `${productName} に関する脆弱性（CVE）の影響範囲・修正版・対策手順の日本語アドバイザリ配信。`,
    channelUrl: new URL(productPath(productName), origin).href,
    selfUrl: new URL(sitePath(`products/${slug}/rss.xml`), origin).href,
    origin,
    advisories,
  });
};
