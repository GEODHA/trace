# Demo reporting game (booth demo)

`trace.geodha.org/demo` is the Clean Street Challenge: a small low-poly 3D street with five garbage
spots and a virtual phone running a copy of the GEODHA app's screens. Visitors walk around, open
the phone, report each spot, file it on GBA Sahaaya and follow it until the spot is really clean.
It teaches the real app's flow in a few minutes.

`trace.geodha.org/start` (the SolveCon banner QR code) also points here for now; see
`shortlinks/config.ts` to point it back to geodha.org after the event.

It is a static page, not an Expo route, so it loads fast on booth phones and does not touch the
app bundle:

```
public/demo/index.html          The page: styles (the app's brutal theme), HUD, phone frame, overlays
public/demo/game.js             The phone app screens, the game's tasks and timeline, card matching
public/demo/world.js            The 3D street (three.js): player, walking, camera, truck, viewfinder
public/demo/data.js             The five spots and the categories (the app's own labels and colours)
public/demo/three.module.min.js three.js r170, vendored unchanged (MIT licence in its header)
public/demo/img/                The eight photo cards (blurred where people or numbers showed) and the logo
```

Cloudflare Pages serves `public/` as it is, so it is live once `main` deploys. No build step,
no network calls after the page loads. Run `python3 -m http.server` in `public/demo/` to try it.

## What a visitor does

- **Walk:** joystick or tap the ground on a phone; WASD, arrow keys or a click on a computer.
  `P` or the green Open phone button opens the phone; the round ✕ at its top right, a swipe down (from the strip above it, or from the screen when it is scrolled to the top) or `Esc` closes it. The street behind the open phone is darkened so the phone stands out. It always opens on the Report
  tab, where a Next step card says what to do and has a button for it. On a computer the phone sits on the right and the street stays
  playable.
- **Report:** the phone's Report tab shows a live camera view of the street. Near a spot, a tap
  takes the photo and opens Review Details as in the app: the GPS location card ("GEODHA
  auto-detects your location when you take a photo"), a few seconds of AI reading the photo, then
  the AI suggestion card (spot 3 is deliberately wrong at 64%: it says Dump for building debris), size, description, landmark and
  Cancel / Submit Report.
- **File on Sahaaya:** after a report, Submit to GBA Sahaaya is the main button, with the report details and other options folded away below it, as in the app. It files the complaint straight away (the real app's GBA
  account link and OTP are skipped to keep it quick) and shows its ID.
- **Follow up:** GBA updates arrive as GEODHA app notifications that say "GBA/BBMP" (for example "GBA/BBMP closed your complaint"), on a fast clock (a game day is 8 seconds).
  - Spots 1 and 4: the truck comes, GBA closes it, the visitor confirms with a cleanup photo. Spot 4 is a mega dump by the park,
    a wide mound of garbage, sacks and tyres taller than a person. Its first complaint is closed with only the
    outer part cleared; the cleanup photo shows it is still dirty, the visitor resubmits, and the second complaint clears it fully.
  - Routing only compares two departments: garbage goes to Solid Waste Management and building debris to Engineering.
  - Spot 5 (burning on an empty plot): GBA closes it with "This is a private property. We will
    clean it, but this is the responsibility of the property owner." The cleanup photo still
    confirms it.
  - Spot 2: GBA closes it but nobody cleaned it. A failed cleanup photo or "Yes, still there"
    offers a pretend call to GBA 1533 to escalate (which re-files it and gets it cleared fast). Spot 2 has no Resubmit,
    so 1533 is the way forward; its closed complaint card has a Call GBA 1533 button. After any report is submitted, "More you can do" also has a "Closed but not
    cleaned?" card pointing to 1533.
  - Spot 3: if the AI's wrong category (Dump) is left in, GBA rejects it with "We are clearing
    garbage daily. This is debris pertaining to the engineering department. Please file another
    complaint." The visitor reports it again under Debris, and that complaint is cleared as usual.
- **Neighbour's report (bonus):** spot 6, Lane by the houses, was reported by a neighbour and GBA
  has already cleaned it. Its photo is a picture of the spot from the game, taken before it was cleaned. The visitor walks there and confirms it with a cleanup photo. A
  notification points to it after about 45 seconds, and Next step suggests it once most spots are reported.
- **Landmark (bonus):** typing a landmark on Review Details gives +15.
- **Document and share:** once all five are reported, the Account tab builds a ward
  documentation report that can be shared (a pretend share sheet).
- **Score:** 5 main and 10 bonus tasks. The tasks list and the scorecard each have a round ✕ at the top right that goes back to the street (from the scorecard, play carries on). The scorecard links to Google Play, the App Store and
  @geodha_org on Instagram.

The Map tab shows every spot's status and can walk the player there.

The Blog tab opens with "Curious about a problem? Talk to the GEODHA team at the stall." Below
it, "Quick questions" asks one short question per kind of waste. Any answer shows a one-line answer
and "Want to know more? Ask us at the GEODHA stall.", so the quiz leads people to talk to the team.
After a report, a "Why does this keep happening?" card opens the question for that category.
Answering two completes the bonus task "Think it through". The blog articles and a few app cards
are placeholders that say they are in the real app.

## Rules: it must stay a demo

- **Nothing leaves the phone.** It never submits to a government system, never writes to Firebase
  (Firestore, Storage, Auth or Cloud Functions), and never calls Trace's own `/api/*` functions.
  Complaint IDs and GBA replies are made up in `game.js`.
- **Separate from the real forms.** It does not import anything from `src/` or `firebase/`, so it
  cannot reach a real write path by accident. State lives in memory only; a reload starts fresh.

`scripts/check-routes.mjs` (run by `npm run typecheck`) fails if a file in `public/demo/`,
`src/demo/` or `src/app/demo/` mentions Firebase or the API path, or if `/demo` is also a short link.

## Built for booth phones

- Works from 320 px wide, on phones and computers. Repeated taps are ignored for a moment so a
  double touch does not skip a step.
- Caps the pixel ratio and drops to 1x if the phone struggles. Without WebGL the street becomes
  a row of spot buttons and the game still works.
- Left alone for 4 minutes, it resets for the next visitor. "Play again" does the same at once.

## Photo cards

Card 1 open burning (spot 5), card 2 dumping (spot 2), card 3 construction debris (spot 3),
card 4 garden waste (sent to Solid Waste Management), cards 5 and 6 more dumping and cards 7 and 8 animals at garbage
(all spot 2). Spot 1 (litter) has no card. Card mode on the Report tab opens the
camera; the photo is compared on the phone with the eight card images (colour and layout, at a few
crops and rotations). If it is not sure, the visitor taps the matching card.

The Report screen has a Street / Card switch next to its title. Card mode shows a "Snap a photo card"
button and the eight cards to tap directly, with a dot on cards already reported.

A card makes its own report ("Photo card N, near the SolveCon booth"), separate from the five street
spots: it does not move the player, change a street spot or count toward the five. It goes through
the same flow (file, GBA closes it, cleanup photo) and completes the bonus task "Report a printed
photo card".

The top bar has a menu with geodha.org, @geodha_org on Instagram and the store links.
