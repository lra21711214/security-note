import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { siteName } from './presentation';

const OG_CACHE_VERSION = 'v1';
const OG_CACHE_DIR = process.env.OG_CACHE_DIR
  ? resolve(process.env.OG_CACHE_DIR)
  : resolve(process.cwd(), '.og-cache');
const OG_CACHE_ENABLED = process.env.OG_CACHE_DISABLED !== '1';
let ogCacheDirReady = false;

const fontsDir = resolve(process.cwd(), 'src/assets/fonts');
const fontJpRegular = readFileSync(resolve(fontsDir, 'NotoSansJP-Regular.otf'));
const fontJpBold = readFileSync(resolve(fontsDir, 'NotoSansJP-Bold.otf'));
const fontMonoExtraBold = readFileSync(resolve(fontsDir, 'JetBrainsMono-ExtraBold.ttf'));

const WIDTH = 1200;
const HEIGHT = 630;

function brandMark() {
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
      },
      children: [
        {
          type: 'svg',
          props: {
            width: 42,
            height: 42,
            viewBox: '0 0 32 32',
            fill: 'none',
            children: [
              {
                type: 'rect',
                props: {
                  x: '4',
                  y: '3',
                  width: '24',
                  height: '26',
                  rx: '5',
                  fill: '#eff6ff',
                  stroke: '#0969da',
                  strokeWidth: '2.2',
                },
              },
              {
                type: 'path',
                props: {
                  d: 'M10 11h12M10 16h6',
                  stroke: '#0969da',
                  strokeWidth: '2.2',
                  strokeLinecap: 'round',
                },
              },
              {
                type: 'circle',
                props: { cx: '22', cy: '21', r: '6', fill: '#0969da' },
              },
              {
                type: 'path',
                props: {
                  d: 'M19.5 21.2l1.7 1.7 3.5-3.6',
                  stroke: '#ffffff',
                  strokeWidth: '2',
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                },
              },
            ],
          },
        },
        {
          type: 'span',
          props: {
            style: {
              fontFamily: 'Noto Sans JP',
              fontSize: '28px',
              fontWeight: 700,
              color: '#0f172a',
            },
            children: siteName,
          },
        },
      ],
    },
  };
}

function sideRow(label: string, value: string, { last = false, compact = false } = {}) {
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        paddingBottom: last ? '0px' : '16px',
        borderBottom: last ? 'none' : '1px solid #cbd5e1',
      },
      children: [
        {
          type: 'span',
          props: {
            style: {
              fontFamily: 'Noto Sans JP',
              fontSize: '18px',
              fontWeight: 700,
              color: '#64748b',
            },
            children: label,
          },
        },
        {
          type: 'span',
          props: {
            style: {
              fontFamily: 'Noto Sans JP',
              fontSize: compact ? '22px' : '25px',
              fontWeight: 700,
              color: '#0f172a',
              lineHeight: 1.32,
            },
            children: value,
          },
        },
      ],
    },
  };
}

function fitTitle(raw: string): { text: string; fontSize: number } {
  const clean = raw.trim();
  const text = clean.length > 68 ? `${clean.slice(0, 67)}…` : clean;
  if (text.length <= 36) return { text, fontSize: 48 };
  if (text.length <= 50) return { text, fontSize: 42 };
  return { text, fontSize: 38 };
}

async function renderPng(tree: unknown): Promise<Uint8Array> {
  const svg = await satori(tree as Parameters<typeof satori>[0], {
    width: WIDTH,
    height: HEIGHT,
    fonts: [
      { name: 'Noto Sans JP', data: fontJpRegular, weight: 400, style: 'normal' },
      { name: 'Noto Sans JP', data: fontJpBold, weight: 700, style: 'normal' },
      { name: 'JetBrains Mono', data: fontMonoExtraBold, weight: 800, style: 'normal' },
    ],
  });
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } });
  return resvg.render().asPng();
}

async function renderCachedPng(cacheKeyPayload: unknown, buildTree: () => unknown): Promise<Uint8Array> {
  if (!OG_CACHE_ENABLED) {
    return renderPng(buildTree());
  }
  const hash = createHash('sha256')
    .update(JSON.stringify({ v: OG_CACHE_VERSION, siteName, payload: cacheKeyPayload }))
    .digest('hex')
    .slice(0, 24);
  const targetPath = resolve(OG_CACHE_DIR, `${hash}.png`);
  if (existsSync(targetPath)) {
    try {
      return new Uint8Array(readFileSync(targetPath));
    } catch {
      // Fall through to re-render if cache read fails
    }
  }
  const png = await renderPng(buildTree());
  try {
    if (!ogCacheDirReady) {
      mkdirSync(OG_CACHE_DIR, { recursive: true });
      ogCacheDirReady = true;
    }
    const tmpPath = `${targetPath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    writeFileSync(tmpPath, png);
    renameSync(tmpPath, targetPath);
  } catch {
    // Non-fatal in read-only build environments
  }
  return png;
}

export async function renderArticleOgPng(input: {
  id: string;
  title: string;
  product: string;
  categoryLabel: string;
  cvss: number | null;
  cvssVersion: string | null;
}): Promise<Uint8Array> {
  return renderCachedPng({ kind: 'article', ...input }, () => {
    const { text: titleText, fontSize: titleSize } = fitTitle(input.title);
    const scoreText = input.cvss != null ? input.cvss.toFixed(1) : '未評価';
    const scoreLabel = input.cvssVersion ? `CVSS ${input.cvssVersion}` : 'CVSS スコア';
    const longProduct = input.product.length > 16;

    return {
    type: 'div',
    props: {
      style: {
        width: `${WIDTH}px`,
        height: `${HEIGHT}px`,
        display: 'flex',
        backgroundColor: '#ffffff',
        border: '2px solid #dbe4ef',
        fontFamily: 'Noto Sans JP',
      },
      children: [
        // Left main column
        {
          type: 'div',
          props: {
            style: {
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '50px 52px 46px 56px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: { display: 'flex', flexDirection: 'column' },
                  children: [
                    {
                      type: 'div',
                      props: {
                        style: {
                          display: 'flex',
                          alignItems: 'center',
                          fontFamily: 'JetBrains Mono',
                          fontSize: '30px',
                          fontWeight: 800,
                          color: '#0969da',
                          letterSpacing: '0.02em',
                        },
                        children: input.id,
                      },
                    },
                    {
                      type: 'div',
                      props: {
                        style: {
                          display: 'flex',
                          fontFamily: 'Noto Sans JP',
                          fontSize: `${titleSize}px`,
                          fontWeight: 700,
                          color: '#0f172a',
                          lineHeight: 1.34,
                          marginTop: '18px',
                        },
                        children: titleText,
                      },
                    },
                  ],
                },
              },
              brandMark(),
            ],
          },
        },
        // Right evergreen spec column (CVSS + Product + Category)
        {
          type: 'div',
          props: {
            style: {
              width: '344px',
              backgroundColor: '#f1f5f9',
              borderLeft: '2px solid #e2e8f0',
              padding: '48px 36px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start',
              gap: '34px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: {
                    backgroundColor: '#ffffff',
                    border: '2px solid #cbd5e1',
                    borderRadius: '16px',
                    padding: '22px 24px',
                    display: 'flex',
                    flexDirection: 'column',
                  },
                  children: [
                    {
                      type: 'span',
                      props: {
                        style: {
                          fontFamily: 'Noto Sans JP',
                          fontSize: '20px',
                          fontWeight: 700,
                          color: '#64748b',
                        },
                        children: scoreLabel,
                      },
                    },
                    {
                      type: 'span',
                      props: {
                        style: {
                          fontFamily: input.cvss != null ? 'JetBrains Mono' : 'Noto Sans JP',
                          fontSize: input.cvss != null ? '68px' : '40px',
                          fontWeight: input.cvss != null ? 800 : 700,
                          color: '#0f172a',
                          lineHeight: 1.05,
                          marginTop: '8px',
                        },
                        children: scoreText,
                      },
                    },
                  ],
                },
              },
              {
                type: 'div',
                props: {
                  style: { display: 'flex', flexDirection: 'column', gap: '18px' },
                  children: [
                    sideRow('対象製品', input.product, { compact: longProduct }),
                    sideRow('分野', input.categoryLabel, { last: true }),
                  ],
                },
              },
            ],
          },
        },
      ],
    },
    };
  });
}

export async function renderDefaultOgPng(): Promise<Uint8Array> {
  return renderCachedPng({ kind: 'default' }, () => ({
    type: 'div',
    props: {
      style: {
        width: `${WIDTH}px`,
        height: `${HEIGHT}px`,
        display: 'flex',
        backgroundColor: '#ffffff',
        border: '2px solid #dbe4ef',
        fontFamily: 'Noto Sans JP',
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '50px 52px 46px 56px',
            },
            children: [
              {
                type: 'div',
                props: {
                  style: { display: 'flex', flexDirection: 'column' },
                  children: [
                    {
                      type: 'span',
                      props: {
                        style: {
                          fontFamily: 'JetBrains Mono',
                          fontSize: '26px',
                          fontWeight: 800,
                          color: '#0969da',
                          letterSpacing: '0.03em',
                        },
                        children: 'PRIMARY SOURCE · CVE',
                      },
                    },
                    {
                      type: 'div',
                      props: {
                        style: {
                          display: 'flex',
                          fontFamily: 'Noto Sans JP',
                          fontSize: '46px',
                          fontWeight: 700,
                          color: '#0f172a',
                          lineHeight: 1.34,
                          marginTop: '18px',
                        },
                        children: '脆弱性の影響範囲・修正版・対応手順を、一次情報ベースで日本語整理。',
                      },
                    },
                    {
                      type: 'div',
                      props: {
                        style: {
                          display: 'flex',
                          fontFamily: 'Noto Sans JP',
                          fontSize: '24px',
                          fontWeight: 400,
                          color: '#475569',
                          lineHeight: 1.5,
                          marginTop: '18px',
                        },
                        children: 'CVE・CISA KEV・JVN・OS公式パッケージの修正状況をわかりやすく確認できます。',
                      },
                    },
                  ],
                },
              },
              brandMark(),
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: {
              width: '344px',
              backgroundColor: '#f1f5f9',
              borderLeft: '2px solid #e2e8f0',
              padding: '48px 36px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: '22px',
            },
            children: [
              sideRow('主な一次情報', 'CVE / KEV / JVN', { compact: true }),
              sideRow('OS バックポート', 'RHEL / Ubuntu / Debian / Alpine', { compact: true }),
              sideRow('言語パッケージ', 'pip / npm / Composer 等', { last: true, compact: true }),
            ],
          },
        },
      ],
    },
  }));
}
