# Trace design guidelines

Trace follows the visual language of the Geodha app (`geodha-org`, `src/theme/` and `src/ui/brutal/`), adapted from React Native to plain HTML and CSS. The two apps share accounts and people move between them, so they should feel like one product: friendly, flat, outlined, and green.

Everything below lives in [`src/styles.css`](src/styles.css). Use its tokens; never type a raw colour, radius, shadow or font size into a rule or a `style={{}}`.

## Principles

1. **Field first.** Most people use Trace on a phone, outdoors, in sunlight, often on a slow connection. Big tap targets (44px minimum, 48px on phones), high contrast, and nothing that needs a hover.
2. **Outlined and flat.** Surfaces have a 2px ink border and a hard offset shadow with no blur. No gradients, no soft drop shadows, no glass.
3. **One main action per screen.** It is the green `button.primary`. Everything else is the paper outline button or a text link.
4. **Colour means something.** Green is primary and "done", amber is "needs attention", red is destructive or an error, blue is information. Use the same colour for the same meaning everywhere.
5. **Say it plainly.** Short sentences, sentence case, no jargon. Tell people what happened and what to do next.

## Logo

- Files: [`public/brand/geodha-logo.png`](public/brand/geodha-logo.png) (mark and wordmark, from Geodha's `assets/images/LOGO_Text_PNG.png`), [`assets/brand/icon.png`](assets/brand/icon.png) (app icon) and [`assets/brand/favicon.png`](assets/brand/favicon.png).
- **For now, screens carry no logo and no GEODHA name**, so new partners feel free to use Trace as their own tool. Only the browser tab title and the app icon name GEODHA. The files stay here for when that changes.
- The full logo is dark artwork on white. If it comes back, put it on a white chip in both themes; don't recolour, stretch or crop it.
- The mark is also drawn by `<BrandMark />` in [`src/ui.tsx`](src/ui.tsx), an SVG copy of the icon. Its fills stay brand yellow `#FFCC00`, leaf green `#66CC00` and water blue `#0099FF`; the outline follows `--logo-ink`, which turns light in dark mode. These three colours belong to the logo only, never to the interface.
- The product name is **Trace**, shown only as the title of the sign-in page.

## Colour

From the Geodha palette (`src/theme/palette.ts`). Light and dark values switch automatically with the device setting.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#E7F6ED` green 50 | `#0D160F` | Page background |
| `--surface` | `#FFFFFF` | `#18231C` | Cards, inputs, buttons |
| `--surface-alt` | `#F1F3EE` | `#2F392F` | Hover, disabled, placeholders |
| `--ink` | `#18231C` | `#F1F3EE` | Text, borders |
| `--muted` | `#5F6A5E` | `#CBD3C6` | Secondary text, table headers |
| `--line` | `#E4E8DF` | `#465146` | Dividers inside a card |
| `--primary` | `#16864F` green 600 | `#6CC696` green 300 | Main action, active tab, "done" |
| `--primary-text` | `#116D41` | `#6CC696` | Links and green text |
| `--info` | `#2863A7` | `#7CB1F2` | Information, second form card |
| `--warn` / `--warn-soft` | `#885000` / `#FFF3DB` | `#FFDEAA` / `#332612` | Missing answers, pending approval |
| `--danger` | `#AA2626` | `#EA7373` | Errors, destructive actions |
| `--wet` `--dry` `--reject` | green / blue / red | lighter tints | Waste streams, always these three |

Text on `--primary` uses `--primary-fg`. Keep body text at 4.5:1 contrast or better; check new pairs before using them.

**Maps** draw SVG through Leaflet, which cannot read CSS variables, so their colours are literals in `MAP_COLORS` in `src/ui.tsx`: blackspot red `#C93333`, available green `#16864F`, locked amber `#C27C0E`, vacant grey `#788577`. Markers have a 2px ink outline. Keep these in step with this table.

## Type

- **Inter** (variable, latin subset), self-hosted at [`public/fonts/inter-latin.woff2`](public/fonts/inter-latin.woff2) under the SIL Open Font License. It falls back to the system UI font.
- Body 15px / 1.5, regular. Labels 14px semibold. Small print 13px.
- Headings are bold with tight tracking: page title (`h1`) 32px (28px on phones, 48px on sign-in), section (`h2`) 20px, sub-section (`h3`) 16 to 18px.
- Small-caps style labels (table headers, pills, stat labels) are 11 to 12px, bold, uppercase, `letter-spacing: 0.4px`.
- Numbers in tables and stats use tabular figures.

## Shape and space

| Token | Value | Use |
| --- | --- | --- |
| `--border` | 2px | Every outline. Never 1px. |
| `--r-sm` | 12px | Inputs, thumbnails, options |
| `--r-md` | 18px | Buttons, stat tiles, maps, phone cards |
| `--r-lg` | 26px | Cards, tab bar |
| `--r-pill` | 999px | Pills, desktop tabs |
| `--shadow-sm` | 3px 3px 0 | Outline buttons, stat tiles, focused inputs |
| `--shadow-md` | 4px 4px 0 | Cards, primary button, form cards |
| `--shadow-lg` | 6px 6px 0 | The one hero card on a page (sign-in) |
| `--s-1` to `--s-8` | 4 to 32px | Spacing, in 4px steps |

## Components

All are plain elements with classes; there is no component library.

- **Page.** `.page` scrolls (Expo's reset blocks body scrolling) and holds a `<main>` up to 1160px wide. Use `.narrow` (600px) for single-column forms.
- **Navigation.** On screens wider than 720px the section tabs sit in a sticky top bar; the active tab is a green pill. On phones they move to a bar docked edge to edge at the bottom, with one rule on top and no shadow, so it reads as part of the screen frame rather than another card; each tab is an icon over its label, and labels always stay visible. `.page.has-tabs > main` has enough bottom padding to scroll the last item clear of the bar.
- **Icons.** `<Icon name="…" />` from `src/ui.tsx`: 24px grid, 2px round stroke, `currentColor`. Add new icons to `ICONS` in the same style. Don't use emoji as icons.
- **Card.** `<section>`, `form.card` or `.card`: surface, 2px ink border, `--r-lg`, `--shadow-md`. A row of filters uses `section.filters-bar` (no shadow), so it reads as a toolbar.
- **Buttons.** Default `<button>` is the paper outline button with a small shadow. `button.primary` is green, `button.big` is 54px tall for the main action, `button.link` looks like a link. A link that acts as a button uses `.button-link`. Pressing a button slides it onto its shadow.
- **Inputs.** 46px tall (48px+ and 16px text on phones, so iOS doesn't zoom), 2px ink border, `--r-sm`. Focus turns the border green and adds a small shadow. Radio and checkbox options (`.options .check`) are full-width outlined rows; the chosen one turns green.
- **Pills.** `.chip` is an uppercase outlined pill. `.warn-chip` for missing or pending, `.wet-chip` for wet waste.
- **Stat tiles.** `.stats` holding `.stat` tiles: uppercase label, a big number, an optional sub-line. Wet, dry and reject tiles carry a coloured top edge.
- **Callouts.** `.banner-link` and `.nearby` are amber-washed outlined boxes for something that needs attention now.
- **Tables.** Uppercase muted headers over an ink rule, light row dividers, a bold footer for totals. Wrap wide tables in `.scroll`.
- **Toast.** `toast()` in `src/lib.ts` shows an ink pill above the tab bar.
- **Maps.** `<MapView points wards focus />`. Outlined with a 2px border and `--r-md`. Pilot-ward outlines come from `src/data/ward-boundaries.json`; the `focus` ward is solid green with a light fill, the others are dashed. In dark mode the tiles are darkened with a CSS filter. Mount a map only when its container is visible (see the Complete tab).
- **Focused form** (`src/gform.tsx`). Shared links and open drafts show only the form, like Google Forms, with no branding: a header card with a green top edge (title, description, account, "Draft saved", and the menu button in its corner, which scrolls away with the page), one card per question, section headers as green cards, compact radio rows, and Submit with "Clear form" at the bottom. Everything else goes in the menu. No tab bar.
- **Link lists.** `.link-list` rows (icon tile, title, one-line description, arrow) for lists of forms.
- **Camera.** Always black, in both themes, so the viewfinder reads clearly.

## Ward maps

`src/data/ward-boundaries.json` holds the outline of every pilot ward in `WARDS` (`firebase/functions/src/shared/schemas.ts`), copied from the Geodha app's ward data. After adding a ward to `WARDS`, regenerate it:

```bash
npm run wards:import                                   # reads ../geodha-org
node scripts/import-wards.mjs path/to/geodha-org       # or point it at the Geodha repo
```

BBMP 198 wards come from Geodha's 2015 map (`bbmpLegacyWardBoundaries.json`), matched by number; GBA 369 wards from the 2025 map (`wardBoundaries.json`), matched by name because GBA numbers restart in each corporation. The script stops if a name doesn't match.

## Writing

- Sentence case for titles, buttons and labels: "Submit report", not "Submit Report".
- Buttons say what happens: "Save update", "Export CSV", "Update that one".
- Empty states say what will appear and how: "None. Reports you start are saved here automatically until you submit them."
- Errors say what went wrong and what to do, never a raw error code.

## Checklist for a new screen

- [ ] Uses existing classes and tokens; no raw colours, sizes or shadows.
- [ ] One `button.primary` at most.
- [ ] Works at 360px wide with no sideways scrolling, with the bottom tab bar, and on desktop. Keep gaps tight on phones.
- [ ] Looks right in light and dark mode.
- [ ] Every control is at least 44px tall and reachable by keyboard with a visible focus ring.
- [ ] Loading, empty and error states are written.
