# Geodha Trace

Daily waste-collection records for city sanitation teams. Supervisors log what each route collected, photograph blackspots on site, and record door-to-door household visits. Program leads see collection, segregation and gaps across routes, and export the data.

It is a web app built with Expo (React Native Web), backed by Firebase (Auth, Firestore, Storage, Cloud Functions) and hosted on Cloudflare Pages. It was built for the [Geodha](https://geodha.org) civic waste project and signs people in with their existing Geodha accounts, but it works with any Firebase project.

## Features

| Role            | Can                                                                                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Super admin** | Add people by email and set roles, creating an account for anyone who has none; manage routes (supervisor, ward, vehicles, link workers, waste generators served), vehicles and drivers, and generator types; enter or correct data for any route and any past day; see the dashboard |
| **Supervisor**  | For each assigned route, enter wet, dry and reject waste (kg, default 0) with a comment, for today and up to 2 days back; add blackspots with a geotagged photo, an optional quantity and a comment; record household visits             |
| **Viewer**      | See the dashboard and export CSVs; change nothing                                                                                                                                                                                        |

**Field reporting (pilot).** Anyone who signs in sets up a short profile (name, ward, organization, and role: Supervisor, Link worker / Community mobiliser, or Admin) and can submit reports at once. Choosing Supervisor asks for access to the Complete tab, and choosing Admin asks for data access; a super admin approves both under Setup, Access, and the app shows a "waiting for approval" note meanwhile. Approved supervisors can complete shared survey entries. Approved admins get the Viewer role and see Field data, with ward totals, a map, each report with its photos, and CSV exports, and can use Complete too. The forms (Commercial Waste Generator Survey, Survey of Building Owners and Mixed Waste Report) are defined as data in `firebase/functions/src/shared/forms.ts`, which the app renders and the `traceSubmitReport` function validates. Photos are taken in an in-app camera, so they cannot come from the gallery, and are stamped with the GPS fix and time. Reports in progress are saved as drafts on the phone (IndexedDB, photos included) after every change, survive a lost signal or a closed tab, and resubmitting a draft never saves it twice. The pilot wards are listed in `WARDS` in `shared/schemas.ts`. Each form has a shareable link, `/f/{slug}` (`/f/commercial`, `/f/building`, `/f/mixed-waste`; slugs are set in `forms.ts`). Anyone with the link sees the form; filling it in needs a sign-in and, the first time, a profile. Signed in, the link opens a focused page in the style of Google Forms, with only the form and a collapsed menu (copy link, my reports and drafts, clear form, sign out), and it reopens the person's unfinished draft of that form. Drafts opened from the app use the same page. On phones the app uses a bottom tab bar.

**Completing survey data.** Commercial survey entries are shared with approved supervisors, approved admins and super admins (building surveys, which hold residents' numbers, are not); everyone else sees only their own reports. The Firestore rules and `traceUpdateReport` both check this. The Complete tab lists a ward's entries with the required answers they still lack, filterable by street and by collector (GBA, any private vendor or one vendor, N.A., not recorded) and searchable by name, and shown on a ward map where tapping a point opens that entry; tapping one opens it as a draft to fill in after a visit or call. An update may leave questions blank (the owner may be away) and every change is kept in the entry's `edits` history. For people who may complete entries, a new survey warns when an entry already exists within 50 m and offers to update it instead; for others the check is skipped. The form follows the Kasavanahalli survey review: location from the phone, street from the ward's list, required collection questions with "Don't know", separate paths for shops and apartments (flats, composting), who collects the waste (GBA, private vendor or N.A.) with the collector's name and phone for every entry, waste types with a single dry waste option, the owner's name and phone (each may be marked N.A. when it cannot be had), other ways the waste is handled as an optional extra, and quantity bands up to over 100 kg. Entries saved under an earlier version of the form, including the imported ones, are read in the current shape by `upgradeAnswers` in `forms.ts` (the old single "who takes the waste" answer becomes the collector or an extra, "Dry" and "Recyclable" become the one dry waste option, and the old vendor fee is dropped), and are stored that way the next time someone saves them.

**Importing the Google Form responses.** The cleaned Kasavanahalli workbook (sheet "Clean Data") is imported as commercial survey entries with their old IDs (`gform_KWG-001`…), supervisor names and Google Drive photo links; approximate locations count as missing so they are re-taken on the next visit. The workbook holds personal data, so keep it out of the repository:
```bash
npm run functions:build
node scripts/import-commercial.mjs path/to/Kasavanahalli_Waste_Generators_Geocoded_v4.xlsx --dry-run
node scripts/import-commercial.mjs path/to/Kasavanahalli_Waste_Generators_Geocoded_v4.xlsx
```
Running it again skips entries already imported, so edits made in the app are kept (`--force` overwrites them).

**Mixed Waste Report.** *Only super admins see and use it for now, while it is tried out before roll-out (`superAdminOnly` in `forms.ts`; the house registry is limited to super admins in `firestore.rules` too). Remove that flag, and widen the `trace_houses` rule to `traceCanViewAll()`, to roll it out.* Built for quick reporting by field workers and waste collectors: a live photo of the waste, mixed or segregated, and submit. The location comes from the photo's GPS stamp, and can be replaced with the phone's location or a pin on a map (drag the map under the pin), for a poor fix or a spot across the road. The address is filled in from the location and can be corrected. Optional details let the same house be tracked over visits: once located, the form lists houses already registered within 50 m, each with its history (visits, times mixed, awareness, penalties, last visit), or "New house" asks for the type of building, number of families or flats, BBMP code, owner and resident names and mobiles, and a photo. Awareness done, penalty (with amount), vehicle number and remarks (for example an owner who refuses and claims political backing) are optional too. Houses live in `trace_houses`: a new house is registered when its first report is submitted, and a Survey of Building Owners entry becomes a house the first time a report picks it. Each report on a house adds to its counts, so "how many times awareness was done" is counted, not typed. The lookup goes through `traceNearbyHouses`, which never returns phone numbers; only admins read `trace_houses` directly. Field data lists houses with repeat mixers first and exports them as CSV. The vehicle number is remembered on the phone for the next report.

**Household survey.** BBMP code with marking number, status (Available, Locked, Vacant), link worker, auto number, building owner and citizen names and mobiles, and site address. GPS is captured automatically and the street is filled in from it. Owner and citizen details are required only for an Available house. A BBMP code recorded before updates that household and keeps a visit history; blank answers on a revisit keep earlier ones.

**Dashboard.** Date range and route filters; totals and segregation; tables by route and by day; route-days missing an entry; a map of blackspots and households; a photo gallery; visits per link worker; CSV exports of entries, blackspots and households.

The interface works on phones and desktops, in light and dark mode, and follows the Geodha design language described in [DESIGN.md](DESIGN.md). Maps outline the pilot wards.

## How it works

```
Browser (Expo web app on Cloudflare Pages)
  ├─ reads Firestore directly, limited by role in firebase/firestore.rules
  ├─ uploads photos to Storage, limited by firebase/storage.rules
  ├─ writes only through callable Cloud Functions (trace*), which check role and staff record
  └─ /api/reverse-geocode (Cloudflare Pages Function) turns GPS into a street address
       with a Google Maps key kept as a Cloudflare secret
```

Trace runs in the same Firebase project as the Geodha app and shares its accounts, but each app owns its own data and rules, so a change to one cannot break the other:

| | Geodha app | Trace |
| --- | --- | --- |
| Sign-in accounts | Firebase Auth | the same accounts |
| Firestore | `(default)` database, rules in the Geodha repo | `trace` database, rules in this repo |
| Storage | default bucket | its own bucket |
| Cloud Functions | `default` codebase | `trace` codebase, every function named `trace*` |
| People | `users/{uid}` profile (username, avatar, city), written only by Geodha | `trace_staff/{uid}`: name, mobile, role, plus a copy of the Geodha profile |

**Shared profiles.** Trace reads Geodha's `users/{uid}` and never writes it. When a super admin adds someone, `traceSetStaff` copies their Geodha username, avatar and city onto the staff record, and `traceSyncProfile` keeps that copy current when they edit their Geodha profile. A person's real name and work mobile belong to Trace, since Geodha profiles do not hold them.

**New people.** If no account uses the email, `traceSetStaff` creates the sign-in account only and the person is emailed a link to set a password (or they can use Google with the same address). Their Geodha profile is created by Geodha's own onboarding if they ever open that app. Trace never deletes accounts: removing someone switches off their Trace access only.

**Roles.** A person's Trace role is the custom claim `traceRole`, merged with any other claims, plus their staff record. Claims sit on the shared account, so any Geodha code that sets claims must merge rather than replace them; if it ever does replace them, `traceRestoreRole` puts the role back from the staff record the next time the person opens Trace. Access to Complete is a separate claim, `traceComplete`, set from the person's approved profile (`supervisorStatus` or `adminStatus`), because `traceRole` `supervisor` already means a route supervisor for Daily entry and Households. Like the role, it is merged with other claims, restored by `traceRestoreRole`, and checked against the live profile in both the rules and the function, so removing approval takes effect at once.

## Repository layout

```
src/app/                    Screens (expo-router), plain HTML elements
src/lib.ts                  Firebase client, auth, reads, callables, photo and GPS capture, CSV
src/ui.tsx                  Photo, map, brand mark and icon components
src/form.tsx                Renders a reporting form; src/camera.tsx is the live geotagged camera
src/gform.tsx               The focused form page (shared links /f/{slug} and drafts)
src/signin.tsx              Google and email sign-in
src/drafts.ts               Report drafts in IndexedDB and their submission
firebase/functions/src/shared/forms.ts   The reporting forms and their validation
src/styles.css              The stylesheet and design tokens, light and dark mode (see DESIGN.md)
src/data/ward-boundaries.json  Outlines of the pilot wards, drawn on the maps
public/                     Served as is: the Geodha logo and the Inter font
firebase/functions/src/     Cloud Functions (index.ts) and shared/schemas.ts, used by the app too
firebase/*.rules            Firestore and Storage security rules
functions/                  Cloudflare Pages Functions: reverse geocoding and scan counts (api/), short link (start)
shortlinks/config.ts        Where the short links go (the one place to change them)
public/demo/                Booth demo game at /demo (static, mock data only; see src/demo/README.md)
src/demo/                   Notes and rules for the demo
scripts/bootstrap.mjs       Create the first super admin and seed vehicles and generator types
scripts/import-commercial.mjs  Import the Google Form survey responses
scripts/import-wards.mjs    Copy the pilot ward outlines from the Geodha app
scripts/smoke-test.mjs      End-to-end checks of roles, rules and functions against the emulators
```

## Local development

Requirements: Node 22, Java 21 and the Firebase CLI.

```bash
npm install && npm --prefix firebase/functions install
cp .env.example .env    # set EXPO_PUBLIC_USE_EMULATORS=true and any non-empty API key and app ID
npm run emulators       # terminal 1
npm start               # terminal 2, opens http://localhost:8081
FIRESTORE_EMULATOR_HOST=localhost:8080 FIREBASE_AUTH_EMULATOR_HOST=localhost:9099 node scripts/bootstrap.mjs you@example.com "Your Name"
```

Create the user in the Emulator UI (http://localhost:4000) before bootstrapping. `npm run typecheck`, `npm run build` and `npm run test:e2e` (with the emulators running) are the checks; set `IMPORT_XLSX=<workbook>` to include the import.

## Deploying your own

You need a Firebase project on the Blaze plan and a Cloudflare account.

1. **Point the repo at your project.** Set your project ID in `.firebaserc`, and the bucket you will create under `targets.<project>.storage.trace`. Put `TRACE_BUCKET=<bucket>` in `firebase/functions/.env.<project>`.
2. **Register a Web app** in Firebase (Project settings, Your apps) and copy its values into `.env` from `.env.example`.
3. **Create the database and bucket.**
   ```bash
   firebase firestore:databases:create trace --location=asia-south1
   ```
   Then add a Storage bucket in the Firebase console with the name from step 1.
4. **Deploy rules, indexes and functions.** This touches only the `trace` database, the trace bucket and the `trace` functions codebase. `traceSyncProfile` listens to `users/{uid}` in the `(default)` database, which must be in `asia-south1` like the functions.
   ```bash
   firebase deploy --only functions:trace,firestore,storage --dry-run
   npm run deploy:backend
   ```
5. **Create the first super admin.** They must already have an account in your project's Firebase Auth; later people can be added from the app. This needs Google credentials (`gcloud auth application-default login`).
   ```bash
   npm run functions:build
   node scripts/bootstrap.mjs you@example.com "Your Name"
   ```
6. **Host on Cloudflare Pages.** In the Cloudflare dashboard, create a Pages project with *Connect to Git* on your fork, production branch `main`, build command `npm run build` and output directory `dist`; every push to `main` then deploys. Node 22 comes from `.nvmrc`. Add the `EXPO_PUBLIC_*` values as build variables (with `EXPO_PUBLIC_USE_EMULATORS=false`) and `FIREBASE_PROJECT_ID` as a runtime variable. Add the Maps key as a secret; use a key restricted to the Geocoding API:
   ```bash
   npx wrangler pages secret put GOOGLE_MAPS_API_KEY --project-name <pages-project>
   ```
7. **Allow sign-in from your domain** under Firebase Authentication, Settings, Authorized domains.

Email and password and Google sign-in work on the web. The set-password email uses Firebase's password reset template, which you can reword under Authentication, Templates. When access is removed, function calls are refused at once, and reads stop when the person's token refreshes (within an hour).

## Short links for printed QR codes

`trace.geodha.org/start` (the banner QR code) is a temporary 302 redirect, sent with `cache-control: no-store` so browsers never keep it. Its destination lives in one place, [`shortlinks/config.ts`](shortlinks/config.ts); change it there and deploy `main`. It is a Cloudflare Pages Function (`functions/start.ts`) that runs before the app loads; every other address is served exactly as before.

`trace.geodha.org/demo` (the booth QR code) is no longer a redirect: it is the static booth demo game in `public/demo/`, see [`src/demo/README.md`](src/demo/README.md).

Visits to `/start` are counted with the time only: no IP address, browser or location is stored. Add `?src=<name>` to a printed code (for example `trace.geodha.org/start?src=hsr-gate`) to count each banner separately. Super admins see the counts under Setup, Links. Counting needs a KV namespace: in the Cloudflare dashboard, create one under Storage & Databases, KV (for example `trace-scans`), then in the Pages project open Settings, Bindings, add a KV namespace binding named `SCANS` for Production, and redeploy. Without it, the links still redirect and nothing is counted.

`npm run typecheck` also runs [`scripts/check-routes.mjs`](scripts/check-routes.mjs), which fails if a short link clashes with an app route or a static folder in `public/`, a short link has no function, a form slug is repeated or not URL-safe, or the demo code imports anything that can reach real data.

To test locally: `npm run build`, then `npx wrangler pages dev dist --kv SCANS`, and open `http://localhost:8788/start`.

## Notes

- Map tiles come from OpenStreetMap's public tile server, which suits light use. For heavy traffic, switch to a tile provider in `src/ui.tsx`.
- Quantities are in kilograms. Dates are calendar days in India Standard Time.

## Licence

[GNU General Public License v3.0](LICENSE).
