// Checks that short links, app routes and form links cannot clash, and that the demo stays a demo.
// Run by `npm run typecheck`; exits 1 with a list of problems.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const problems = [];

// Short link names, from shortlinks/config.ts.
const config = read('shortlinks/config.ts');
const body = config.slice(config.indexOf('SHORT_LINKS = {'));
const links = [...body.matchAll(/^\s{2}(\w[\w-]*): \{ to: '([^']+)'/gm)].map((m) => ({ name: m[1], to: m[2] }));
if (!links.length) problems.push('No short links found in shortlinks/config.ts (has its format changed?)');

// Top-level app paths: route files and folders in src/app, looking inside (group) folders.
const appPaths = new Set();
function scan(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (/^\(.+\)$/.test(entry)) scan(full);
    else if (!entry.startsWith('_') && !entry.startsWith('+')) appPaths.add(entry.replace(/\.(tsx?|jsx?)$/, ''));
  }
}
scan(join(root, 'src/app'));

// Server routes: files and folders in functions/.
const serverPaths = new Set(readdirSync(join(root, 'functions')).map((e) => e.replace(/\.ts$/, '')));

// Static folders in public/ (such as the booth demo in public/demo) are served as they are.
const publicPaths = new Set(readdirSync(join(root, 'public')).filter((e) => statSync(join(root, 'public', e)).isDirectory()));

for (const { name, to } of links) {
  if (appPaths.has(name)) problems.push(`/${name} is both a short link and an app route (src/app/${name}). Remove one.`);
  if (publicPaths.has(name)) problems.push(`/${name} is both a short link and a static folder (public/${name}). Remove one.`);
  if (!existsSync(join(root, `functions/${name}.ts`))) problems.push(`Short link "${name}" has no functions/${name}.ts, so it would not redirect.`);
  if (!/^https:\/\//.test(to)) problems.push(`Short link "${name}" must go to an https:// address.`);
}
for (const p of serverPaths) {
  if (['api', 'tsconfig.json'].includes(p)) continue;
  if (!links.some((l) => l.name === p)) problems.push(`functions/${p}.ts is not a short link in shortlinks/config.ts.`);
}

// Form links live under /f/{slug}; slugs must be unique and URL-safe.
const slugs = [...read('firebase/functions/src/shared/forms.ts').matchAll(/^\s+slug: '([^']+)'/gm)].map((m) => m[1]);
for (const s of slugs) if (!/^[a-z0-9-]+$/.test(s)) problems.push(`Form slug "${s}" must be lowercase letters, digits and dashes.`);
for (const s of new Set(slugs)) if (slugs.filter((x) => x === s).length > 1) problems.push(`Form slug "${s}" is used twice.`);
if (!appPaths.has('f')) problems.push('Form links (src/app/f) are missing.');

// The demo must not reach real data: no Firebase, no Trace data layer, no /api calls.
const FORBIDDEN = [/from ['"]firebase/, /firebaseio\.com|firestore\.googleapis|gstatic\.com\/firebasejs/, /['"]@\/(lib|drafts|gform|form)['"]/, /['"]\.\.?\/(lib|drafts|gform|form)['"]/, /firebase\/functions/, /['"]\/api\//];
function demoFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((e) => {
    const full = join(dir, e);
    if (e === 'three.module.min.js') return []; // vendored three.js (MIT), unchanged
    return statSync(full).isDirectory() ? demoFiles(full) : /\.(tsx?|jsx?|html)$/.test(e) ? [full] : [];
  });
}
const DEMO_DIRS = ['src/demo', 'src/app/demo', 'public/demo'];
for (const file of DEMO_DIRS.flatMap((d) => demoFiles(join(root, d)))) {
  const text = readFileSync(file, 'utf8');
  for (const rule of FORBIDDEN) if (rule.test(text)) problems.push(`${file.slice(root.length)} reaches real data (${rule}). The demo must stay mock-only; see src/demo/README.md.`);
}
if (existsSync(join(root, 'public/demo')) && existsSync(join(root, 'src/app/demo'))) {
  problems.push('Both public/demo and src/app/demo exist. Keep one demo (src/demo/README.md).');
}
if (existsSync(join(root, 'src/app/demo')) && links.some((l) => l.name === 'demo')) {
  problems.push('src/app/demo exists but /demo still redirects: remove the demo short link (src/demo/README.md).');
}

if (problems.length) {
  console.error(`Route check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Routes OK: short links ${links.map((l) => `/${l.name}`).join(', ')}; app paths ${[...appPaths].sort().join(', ')}; form slugs ${slugs.join(', ')}.`);
