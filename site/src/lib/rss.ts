import type { loadCatalog } from './catalog.mjs';
import { exploitLabels, exploitStatus, fixedSummary, fixLabels, fixStatus } from './presentation';
import { advisoryPath } from './urls';

type Advisory = ReturnType<typeof loadCatalog>[number];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderRssFeed(opts: {
  title: string;
  description: string;
  channelUrl: string;
  selfUrl: string;
  origin: URL;
  advisories: Advisory[];
  limit?: number;
}): Response {
  const sorted = [...opts.advisories]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id))
    .slice(0, opts.limit ?? 50);

  const lastBuild = sorted[0]?.updatedAt
    ? new Date(sorted[0].updatedAt).toUTCString()
    : new Date().toUTCString();

  const itemsXml = sorted.map((item) => {
    const link = new URL(advisoryPath(item.id), opts.origin).href;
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
    `    <title>${escapeXml(opts.title)}</title>`,
    `    <link>${escapeXml(opts.channelUrl)}</link>`,
    `    <atom:link href="${escapeXml(opts.selfUrl)}" rel="self" type="application/rss+xml" />`,
    `    <description>${escapeXml(opts.description)}</description>`,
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
}
