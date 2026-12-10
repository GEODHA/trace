// Short links for printed QR codes and banners, served by Cloudflare Pages Functions before the
// app loads (functions/start.ts, functions/demo.ts). This file is the one place to change where
// they go. Changes go live with the next deploy of main.
//
// Rules:
// - Redirects are temporary (302) and never cached, so a printed code can point somewhere new later.
// - Never reuse or remove a name once it is printed; point it somewhere else instead.
// - A name here must not also be an app route (src/app/<name>); scripts/check-routes.mjs checks this.

export interface ShortLink {
  /** Where the link sends people. */
  to: string;
  /** Count each visit (a timestamp only, no personal data) when the SCANS KV binding exists. */
  count: boolean;
}

export const SHORT_LINKS = {
  /** The banner QR code: trace.geodha.org/start */
  start: { to: 'https://www.geodha.org', count: true },
  /**
   * Reserved for the demo reporting flow (src/demo/README.md). Until it is built, it redirects
   * like /start. When it is built, delete this entry and functions/demo.ts so the app's /demo
   * route takes over.
   */
  demo: { to: 'https://www.geodha.org', count: false },
} satisfies Record<string, ShortLink>;

export type ShortLinkName = keyof typeof SHORT_LINKS;
