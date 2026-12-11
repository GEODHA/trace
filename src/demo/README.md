# Demo reporting game (booth demo)

`trace.geodha.org/demo` is a practice version of GEODHA reporting for event booths, built as a
small low-poly 3D street. Visitors tap a garbage spot (or snap one of the printed photo cards),
see a pretend AI check, pick the issue type, submit, and follow the complaint through a
fast-forwarded timeline. The first report always gets "closed by officials" without being
cleaned, so visitors learn to check and reopen it. Points and badges keep it fun.

It is a static page, not an Expo route, so it loads fast on booth phones and does not touch the
app bundle:

```
public/demo/index.html          The page: styles, the sheet UI, and a small loader
public/demo/game.js             The game: 3D street (three.js), screens, mock data, card matching
public/demo/three.module.min.js three.js r170, vendored unchanged (MIT licence in its header)
public/demo/img/                The four photo cards (blurred where people or numbers showed) and the logo
```

Cloudflare Pages serves `public/` as it is, so it is live once `main` deploys. No build step,
no network calls after the page loads. Open it on a phone, or run `python3 -m http.server` in
`public/demo/` to try it locally.

## Rules: it must stay a demo

- **Nothing leaves the phone.** It never submits to a government system, never writes to Firebase
  (Firestore, Storage, Auth or Cloud Functions), and never calls Trace's own `/api/*` functions.
  "Detected issues", departments and status updates are mock data in `game.js`.
- **Separate from the real forms.** It does not import anything from `src/` or `firebase/`, so it
  cannot reach a real write path by accident. State lives in memory only; a reload starts fresh.
- **Clearly labelled.** A yellow strip on every screen says it is a demo and that nothing is sent.

`scripts/check-routes.mjs` (run by `npm run typecheck`) fails if a file in `public/demo/`,
`src/demo/` or `src/app/demo/` mentions Firebase or `/api/`, or if `/demo` is also a short link.

## Built for booth phones

- Tap only: no pinch, drag or swipe. Every 3D spot has a large, forgiving tap area, and every step
  also has a big button, so a shaky or imprecise touch still works. Repeated taps are ignored for
  a moment so a double touch does not skip a step.
- Works from 320 px wide. The 3D view re-frames itself above the bottom sheet as it grows.
- Caps the pixel ratio and drops to 1x if the phone struggles. Without WebGL the spots become
  plain buttons and the game still works.
- Left alone for 4 minutes, it resets for the next visitor. "Play again" does the same at once.

## Photo cards

The printed cards are: card 1 open burning (spot 5), card 2 dumping (spot 2), card 3 debris (spot 3), card 4 plant waste (spot 4). Spot 1 (litter) has no card. "Snap a printed photo card" opens the camera; the photo is
compared on the phone with the four card images (colour and layout, at a few crops and
rotations). If it is not sure, the visitor taps the matching card.
