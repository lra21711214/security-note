import type { APIRoute } from 'astro';
import { loadCatalog } from '../lib/catalog.mjs';
import { exploitLabels, exploitStatus, fixedSummary, fixLabels, fixStatus, siteName } from '../lib/presentation';
import { advisoryPath, sitePath } from '../lib/urls';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const advisories = loadCatalog()
    .filter((item) => item.listed && !item.demo)
    .slice(0, 50);

  const channelLink = new URL(sitePath(), origin).href;
  const selfLink = new URL(sitePath('rss.xml'), origin).href;
  const lastBuild = advisories[0]?.updatedAt ? new Date(advisories[0].updatedAt).toUTCString() : new Date().toUTCString();

  const itemsXml = advisories.map((item) => {
    const link = new URL(advisoryPath(item.id), origin).href;
    const fix = fixLabels[fixStatus(item)];
    const fixedVer = fixedSummary(item);
    const exploit = exploitLabels[exploitStatus(item)];
    const cvss = item.cvss != null ? `CVSS ${item.cvss.toFixed(1)}` : 'CVSS 未評価';
    const meta = [item.product, cvss, `悪用: ${exploit}`, `対応: ${fix}${fixedVer ? `（${fixedVer}）` : ''}`].join(' / ');
    const pubDate = new Date(item.updatedAt).toUTCString();
    return [
      '    <item>',
      `      <title>${escapeXml(`${item.id} ${item.title}`)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
      `      <description>${escapeXml(`[${meta}] ${item.summary}`)}</description>`,
      '    </item>',
    ].join('\n');
  }).join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(siteName)}</title>`,
    `    <link>${escapeXml(channelLink)}</link>`,
    `    <atom:link href="${escapeXml(selfLink)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml('脆弱性の影響範囲、修正版、確認・対策手順を公式一次情報に基づいて日本語で整理したアドバイザリ一覧。')}</description>`,
    '    <language>ja</language>',
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
