// Cloudflare Pages Function: visit counts for the short links (shortlinks/config.ts), for super admins.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { SHORT_LINKS } from '../../shortlinks/config';
import type { ShortLinkEnv } from '../../shortlinks/handler';

interface Env extends ShortLinkEnv {
  FIREBASE_PROJECT_ID: string;
}

const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
/** At most this many visits are read per request (1,000 per page). */
const MAX_PAGES = 50;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Calendar day in India Standard Time for an ISO timestamp. */
const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return json({ error: 'Sign in required' }, 401);
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
    });
    if (payload.traceRole !== 'super_admin') return json({ error: 'No access' }, 403);
  } catch {
    return json({ error: 'Invalid sign-in' }, 401);
  }
  if (!env.SCANS) return json({ configured: false, links: {} });

  const links: Record<string, { total: number; byDay: Record<string, number>; bySource: Record<string, number>; last: string | null; capped: boolean }> = {};
  for (const [name, link] of Object.entries(SHORT_LINKS)) {
    if (!link.count) continue;
    const out = { total: 0, byDay: {} as Record<string, number>, bySource: {} as Record<string, number>, last: null as string | null, capped: false };
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const res: KVNamespaceListResult<{ src?: string }> = await env.SCANS.list({ prefix: `${name}:`, cursor });
      for (const key of res.keys) {
        // name:2026-12-10T05:31:22.123Z:ab12cd34 (the time itself contains colons)
        const at = key.name.slice(name.length + 1, key.name.lastIndexOf(':'));
        out.total += 1;
        const day = istDay(at);
        out.byDay[day] = (out.byDay[day] ?? 0) + 1;
        const src = key.metadata?.src ?? 'none';
        out.bySource[src] = (out.bySource[src] ?? 0) + 1;
        if (!out.last || at > out.last) out.last = at;
      }
      if (res.list_complete) break;
      cursor = res.cursor;
      if (page === MAX_PAGES - 1) out.capped = true;
    }
    links[name] = out;
  }
  return json({ configured: true, links });
};
