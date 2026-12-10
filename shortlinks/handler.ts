// The Pages Function behind each short link: a temporary redirect, plus an anonymous visit count.
import { SHORT_LINKS, type ShortLinkName } from './config';

export interface ShortLinkEnv {
  /** Optional KV namespace for visit counts. Without it, links still redirect and nothing is counted. */
  SCANS?: KVNamespace;
}

/** Visit counts are kept this long, then dropped by KV. */
const KEEP_SECONDS = 2 * 365 * 24 * 60 * 60;

/**
 * Key for one visit: `<link>:<ISO time>:<random>`, with an optional `?src=` label (for example a
 * banner's location) in the metadata. Nothing about the visitor is stored: no IP, browser or place.
 */
export const scanKey = (name: string, at = new Date()) => `${name}:${at.toISOString()}:${crypto.randomUUID().slice(0, 8)}`;

export function shortLink(name: ShortLinkName): PagesFunction<ShortLinkEnv> {
  return async ({ request, env, waitUntil }) => {
    const link = SHORT_LINKS[name];
    if (link.count && env.SCANS && request.method === 'GET') {
      const src = new URL(request.url).searchParams.get('src');
      const label = src && /^[a-z0-9-]{1,32}$/i.test(src) ? src.toLowerCase() : null;
      // Recorded after the response is sent, so counting never slows the redirect or breaks it.
      waitUntil(
        env.SCANS.put(scanKey(name), '', { expirationTtl: KEEP_SECONDS, metadata: label ? { src: label } : undefined }).catch(() => {}),
      );
    }
    return new Response(null, {
      status: 302,
      headers: { location: link.to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
    });
  };
}
