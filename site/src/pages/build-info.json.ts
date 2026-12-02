import type { APIRoute } from 'astro';

export const GET: APIRoute = () => new Response(JSON.stringify({
  commit: process.env.GITHUB_SHA ?? null,
}), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
