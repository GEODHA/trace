// Short links for printed QR codes and banners, served by Cloudflare Pages Functions before the
// app loads (functions/start.ts). This file is the one place to change where
// they go. Changes go live with the next deploy of main.
//
// Rules:
// - Redirects are temporary (302) and never cached, so a printed code can point somewhere new later.
// - Never reuse or remove a name once it is printed; point it somewhere else instead.
// - A name here must not also be an app route (src/app/<name>) or a folder in public/;
//   scripts/check-routes.mjs checks this. /demo is a static page now (public/demo/).

export interface ShortLink {
  /** Where the link sends people. */
  to: string;
  /** Count each visit (a timestamp only, no personal data) when the SCANS KV binding exists. */
  count: boolean;
}

export const SHORT_LINKS = {
  /** The banner QR code: trace.geodha.org/start. Points to the booth demo for SolveCon (Dec 2026);
   *  set it back to 'https://www.geodha.org' afterwards if wanted. */
  start: { to: 'https://trace.geodha.org/demo/', count: true },
} satisfies Record<string, ShortLink>;

export type ShortLinkName = keyof typeof SHORT_LINKS;
