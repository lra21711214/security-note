import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog } from '../src/lib/catalog.mjs';
import { productSlug } from '../src/lib/slugs.mjs';

const dist = new URL('../dist/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dist), 'utf8');
const base = (process.env.SITE_BASE || '/').replace(/\/$/, '');
const origin = process.env.SITE_ORIGIN || 'http://localhost:4321';
const siteNoindex = process.env.SITE_NOINDEX === '1';
const gaId = /^G-[A-Z0-9]{6,20}$/.test((process.env.SITE_GA_ID || '').trim())
  ? process.env.SITE_GA_ID.trim()
  : null;
const googleVerification = /^[A-Za-z0-9_-]{16,128}$/.test((process.env.SITE_GOOGLE_VERIFICATION || '').trim())
  ? process.env.SITE_GOOGLE_VERIFICATION.trim()
  : null;

function checkLocalLinks(html) {
  for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    assert(link.startsWith(`${base}/`), `Link outside site base: ${link}`);
    const path = link.slice(base.length + 1).split(/[?#]/, 1)[0];
    const file = path.endsWith('/') || !path ? join(path, 'index.html') : path;
    assert(existsSync(new URL(file, dist)), `Missing build output for ${link}`);
  }
}

const advisories = loadCatalog();
const listedProducts = new Map();
for (const item of advisories) {
  if (!item.listed) continue;
  const slug = productSlug(item.product);
  const prev = listedProducts.get(slug);
  listedProducts.set(slug, { slug, hasIndexable: (prev?.hasIndexable ?? false) || !item.noindex });
}
const index = read('index.html');
checkLocalLinks(index);
if (gaId) {
  assert(index.includes(`https://www.googletagmanager.com/gtag/js?id=${gaId}`), 'Missing GA4 gtag.js script');
  assert(read('terms/index.html').includes('Google アナリティクス（GA4）'), 'Missing GA4 disclosure in terms page');
} else {
  assert(!index.includes('googletagmanager.com/gtag/js'), 'Unexpected GA4 script when SITE_GA_ID is unset');
}
if (googleVerification) {
  assert(
    index.includes(`<meta name="google-site-verification" content="${googleVerification}"`),
    'Missing google-site-verification meta tag',
  );
} else {
  assert(!index.includes('name="google-site-verification"'), 'Unexpected google-site-verification meta tag');
}
checkLocalLinks(read('kev/index.html'));
checkLocalLinks(read('products/index.html'));
for (const { slug } of listedProducts.values()) {
  checkLocalLinks(read(`products/${slug}/index.html`));
}
checkLocalLinks(read('about/index.html'));
checkLocalLinks(read('terms/index.html'));
checkLocalLinks(read('404.html'));
assert(existsSync(new URL('favicon.svg', dist)), 'Missing favicon.svg');
const defaultOg = readFileSync(new URL('og/default.png', dist));
assert(defaultOg.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), 'Invalid og/default.png');
const robotsTxt = read('robots.txt');
assert(robotsTxt.includes('User-agent: *'), 'Invalid robots.txt');
if (siteNoindex) assert(robotsTxt.includes('Disallow: /'), 'noindex build must disallow in robots.txt');
const rssXml = read('rss.xml');
assert(rssXml.includes('<rss version="2.0"'), 'Invalid rss.xml');
const kevRssXml = read('kev/rss.xml');
assert(kevRssXml.includes('<rss version="2.0"'), 'Invalid kev/rss.xml');
for (const { slug } of listedProducts.values()) {
  const prodRss = read(`products/${slug}/rss.xml`);
  assert(prodRss.includes('<rss version="2.0"'), `Invalid products/${slug}/rss.xml`);
}
const indexJson = JSON.parse(read('advisories-index.json'));
const listedCount = advisories.filter((item) => item.listed).length;
assert(Array.isArray(indexJson) && indexJson.length === listedCount, 'Invalid advisories-index.json count');
const indexJsonIds = new Set(indexJson.map((entry) => entry.id.toLowerCase()));
for (const entry of indexJson.slice(0, 20)) {
  const entryPath = `vulnerabilities/${entry.id.toLowerCase()}/`;
  assert(index.includes(`href="${base}/${entryPath}"`), `Initial SSR index missing ${entry.id}`);
}

// SEO-07: Verify non-empty unique <title>, non-empty <meta name="description">, OGP, and canonical on all main HTML pages
const seenTitles = new Map();
const seoPages = [
  'index.html',
  'kev/index.html',
  'products/index.html',
  ...[...listedProducts.keys()].sort().map((slug) => `products/${slug}/index.html`),
  'about/index.html',
  'terms/index.html',
  ...advisories.map(({ id }) => `vulnerabilities/${id.toLowerCase()}/index.html`),
];
const jsonLdPages = new Set([
  'index.html',
  'kev/index.html',
  'products/index.html',
  ...[...listedProducts.keys()].map((slug) => `products/${slug}/index.html`),
  ...advisories.map(({ id }) => `vulnerabilities/${id.toLowerCase()}/index.html`),
]);
for (const page of seoPages) {
  const html = read(page);
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert(titleMatch && titleMatch[1].trim().length > 0, `${page}: missing <title>`);
  const title = titleMatch[1].trim();
  assert(!seenTitles.has(title), `${page}: duplicate <title> "${title}" (also in ${seenTitles.get(title)})`);
  seenTitles.set(title, page);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/);
  assert(descMatch && descMatch[1].trim().length > 0, `${page}: missing meta description`);
  assert(/<meta\s+property="og:title"\s+content="[^"]+"/.test(html), `${page}: missing og:title`);
  assert(/<meta\s+property="og:description"\s+content="[^"]+"/.test(html), `${page}: missing og:description`);
  assert(/<meta\s+property="og:image"\s+content="https?:\/\/[^"]+\.png"/.test(html), `${page}: missing og:image`);
  assert(/<meta\s+name="twitter:card"\s+content="summary_large_image"/.test(html), `${page}: missing summary_large_image`);
  assert(/<link\s+rel="canonical"\s+href="https?:\/\/[^"]+"/.test(html), `${page}: missing canonical link`);
  if (jsonLdPages.has(page)) {
    assert(html.includes('type="application/ld+json"'), `${page}: missing JSON-LD structured data`);
  }
}
const sitemap = read('sitemap.xml');
if (siteNoindex) {
  const htmlFiles = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'));
  for (const file of htmlFiles) {
    assert(read(file).includes('content="noindex"'), `${file} needs site-wide noindex`);
  }
  assert(!sitemap.includes('<loc>'), 'A noindex site must not advertise URLs in the sitemap');
} else {
  const hasAnyIndexable = advisories.some((item) => !item.noindex);
  if (hasAnyIndexable) {
    assert(sitemap.includes(`<loc>${origin}${base}/kev/</loc>`), 'Missing /kev/ in sitemap.xml');
    for (const { slug, hasIndexable } of listedProducts.values()) {
      assert.equal(
        sitemap.includes(`<loc>${origin}${base}/products/${slug}/</loc>`),
        hasIndexable,
        `Product sitemap mismatch for ${slug}`,
      );
    }
  }
}

const actualIds = existsSync(new URL('vulnerabilities/', dist))
  ? readdirSync(new URL('vulnerabilities/', dist)).sort() : [];
assert.deepEqual(actualIds, advisories.map(({ id }) => id.toLowerCase()).sort());

for (const { id, noindex, listed, schemaVersion, visible, state, scope } of advisories) {
  const path = `vulnerabilities/${id.toLowerCase()}/`;
  const ogPng = readFileSync(new URL(`og/${id.toLowerCase()}.png`, dist));
  assert(ogPng.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), `${id}: invalid og/${id.toLowerCase()}.png`);
  const html = read(`${path}index.html`);
  const canonical = `${origin}${base}/${path}`;
  assert.equal(indexJsonIds.has(id.toLowerCase()), listed, `Index listing mismatch for ${id}`);
  if (!listed) {
    assert(!index.includes(`href="${base}/${path}"`), `Unlisted advisory ${id} leaked into index.html`);
  }
  assert(html.includes(`href="${canonical}"`), `Wrong canonical for ${id}`);
  assert.equal(html.includes('content="noindex"'), siteNoindex || noindex);
  assert.equal(sitemap.includes(`<loc>${canonical}</loc>`), !siteNoindex && !noindex);
  const sections = schemaVersion === 2 ? ['sec-sources'] : ['sources', 'impact', 'check', 'update', 'mitigation', 'verify'];
  if (schemaVersion === 2 && state !== 'withdrawn') {
    sections.push('sec-details', 'sec-versions');
    if ((state !== 'corrected' && scope) || visible.some(({ impact }) => impact.conditions)) sections.push('sec-scope');
    if (visible.length) sections.push('sec-procedures', 'sec-mitigation', 'sec-verify');
  } else if (state === 'withdrawn') {
    assert(!/id="sec-(?:details|scope|versions|procedures|mitigation|verify)"/.test(html), `${id}: withdrawn procedures rendered`);
  }
  for (const section of sections) {
    assert(html.includes(`id="${section}"`), `${id} lacks section ${section}`);
  }
  const anchors = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, anchor]) => anchor);
  const knownAnchors = new Set(anchors);
  assert.equal(anchors.length, knownAnchors.size, `${id}: duplicate anchor ID`);
  for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
    assert(knownAnchors.has(anchor), `${id}: missing target #${anchor}`);
  }
  checkLocalLinks(html);
}
const buildInfo = JSON.parse(read('build-info.json'));
assert.equal(buildInfo.commit, process.env.GITHUB_SHA ?? null);
console.log(`Verified ${advisories.length} static advisory page(s) under ${base || '/'}`);
