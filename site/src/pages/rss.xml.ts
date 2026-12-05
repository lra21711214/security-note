import type { APIRoute } from 'astro';
import { loadCatalog } from '../lib/catalog.mjs';
import { siteName } from '../lib/presentation';
import { renderRssFeed } from '../lib/rss';
import { sitePath } from '../lib/urls';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const advisories = loadCatalog().filter((item) => item.listed && !item.demo);
  return renderRssFeed({
    title: siteName,
    description: '脆弱性の影響範囲、修正版、確認・対策手順を公式一次情報に基づいて日本語で整理したアドバイザリ一覧。',
    channelUrl: new URL(sitePath(), origin).href,
    selfUrl: new URL(sitePath('rss.xml'), origin).href,
    origin,
    advisories,
  });
};
