import type { APIRoute } from 'astro';
import { renderDefaultOgPng } from '../../lib/og';

export const GET: APIRoute = async () => {
  const png = await renderDefaultOgPng();
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
