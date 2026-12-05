import type { APIRoute } from 'astro';
import { loadCatalog } from '../../lib/catalog.mjs';
import { exploitStatus, siteName } from '../../lib/presentation';
import { renderRssFeed } from '../../lib/rss';
import { sitePath } from '../../lib/urls';

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const advisories = loadCatalog().filter(
    (item) => item.listed && !item.demo && exploitStatus(item) === 'confirmed',
  );
  return renderRssFeed({
    title: `${siteName} — 悪用確認済み（CISA KEV）`,
    description: 'CISA KEV（悪用確認済み脆弱性カタログ）に掲載された脆弱性のみの日本語アドバイザリ配信。',
    channelUrl: new URL(sitePath('kev/'), origin).href,
    selfUrl: new URL(sitePath('kev/rss.xml'), origin).href,
    origin,
    advisories,
  });
};
