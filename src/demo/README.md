# Demo reporting flow (reserved, not built yet)

`trace.geodha.org/demo` is reserved for a mock reporting flow to show people how reporting could
work: snap a photo, detect the issue automatically, pick the department, and follow its status.
Until it is built, `/demo` redirects (see `shortlinks/config.ts`).

## Rules: it must stay a demo

- **Nothing leaves the phone.** It never submits to a government system, never writes to Firebase
  (Firestore, Storage, Auth or Cloud Functions), and never calls Trace's own `/api/*` functions.
  "Detected issues", departments and status updates are mock data in this folder.
- **Separate from the real forms.** Its code lives in `src/demo/` and its screen in `src/app/demo/`.
  It does not import `src/lib.ts`, `src/drafts.ts`, `src/gform.tsx`, `src/form.tsx` or `firebase/*`,
  so it cannot reach a real write path by accident. It may use `src/ui.tsx` and `src/styles.css`
  for the look. If it needs storage, use memory or `sessionStorage` under a `trace-demo:` prefix.
- **Clearly labelled.** Every demo screen says it is a demo and that nothing is sent.

`scripts/check-routes.mjs` (run by `npm run typecheck`) fails if a file in `src/demo/` or
`src/app/demo/` imports any of the above.

## Turning it on

1. Build the flow in `src/demo/` and add the screen at `src/app/demo/index.tsx` (outside the
   signed-in `(app)` group, so anyone can open it).
2. Delete the `demo` entry in `shortlinks/config.ts` and the file `functions/demo.ts`, so the
   app's `/demo` route takes over from the redirect.
