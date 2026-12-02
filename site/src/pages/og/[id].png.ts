import type { APIRoute } from 'astro';
import { loadCatalog } from '../../lib/catalog.mjs';
import { renderArticleOgPng } from '../../lib/og';
import { classifyCategory } from '../../lib/taxonomy';

export function getStaticPaths() {
  return loadCatalog().map((item) => ({
    params: { id: item.id.toLowerCase() },
    props: { item },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const { item } = props as { item: ReturnType<typeof loadCatalog>[number] };
  const category = classifyCategory(item.product, item.title);
  const png = await renderArticleOgPng({
    id: item.id,
    title: item.title,
    product: item.product,
    categoryLabel: category.label,
    cvss: item.cvss,
    cvssVersion: item.cvssVersion,
  });
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
