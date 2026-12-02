// Imports the Kasavanahalli commercial waste generator survey (Google Form responses, cleaned and
// geocoded in Kasavanahalli_Waste_Generators_Geocoded_v4.xlsx, sheet "Clean Data") as reports of the
// commercial-generator form, so supervisors can complete their missing answers in the app.
//
// Usage: npm run functions:build && node scripts/import-commercial.mjs <file.xlsx> [--dry-run] [--force]
//   --dry-run  print what would be imported, write nothing
//   --force    overwrite reports already imported (this discards edits made in the app since)
// Production needs Google credentials (gcloud auth application-default login). Against the
// emulators, set FIRESTORE_EMULATOR_HOST first. The workbook holds personal data: keep it out of git.
import { createRequire } from 'node:module';
import readXlsxFile from 'read-excel-file/node';
import { projectId } from './project.mjs';

const require = createRequire(new URL('../firebase/functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const forms = require('./lib/shared/forms.js');

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
if (!file) {
  console.error('Usage: node scripts/import-commercial.mjs <file.xlsx> [--dry-run] [--force]');
  process.exit(1);
}

const form = forms.formById('commercial-generator');
const field = (id) => form.fields.find((f) => f.id === id);
const WARD = 'gba-131';

// Cleaned street names in the workbook -> the ward's street list.
const STREET_ALIASES = {
  'Opp. Green Villas Layout': 'Green Villas Layout',
  'Near Ayyappa Temple': 'Ayyappa Temple area',
  'Birla Circle': 'Birla Circle / PNR Mall',
  'Near PNR Mall': 'Birla Circle / PNR Mall',
  Unknown: null,
};
const RESIDENTIAL_CATEGORIES = ['Apartment', 'PG / mixed use', 'Residential'];
const WASTE_COLUMNS = {
  Wet: 'Wet / organic',
  Dry: 'Dry',
  Recyclable: 'Recyclable (paper, plastic, cardboard, metal, glass)',
  Sanitary: 'Sanitary',
  'Hazardous / biomedical': 'Hazardous / biomedical',
};

const text = (v) => (v == null ? '' : String(v).trim());
/** "11/25/2026 11:06:45", India time -> epoch ms. */
function parseTimestamp(v) {
  if (v instanceof Date) return v.getTime();
  const m = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, mo, d, y, h, mi, s] = m.map(Number);
  return Date.UTC(y, mo - 1, d, h, mi, s) - 5.5 * 3600_000;
}

/** One workbook row -> report answers in the current form's terms, plus notes on what did not fit. */
export function toReport(row) {
  const notes = [];
  const answers = {};
  const lat = Number(row['Final lat']);
  const lng = Number(row['Final lng']);
  const at = parseTimestamp(row.Timestamp) ?? Date.now();
  const located = Number.isFinite(lat) && Number.isFinite(lng);
  const confidence = text(row['Location confidence']);
  const exact = /^Exact|signboard/i.test(confidence);

  if (row['Photo file ID'] && located) {
    answers.shopPhoto = [{ url: `https://drive.google.com/file/d/${text(row['Photo file ID'])}/view`, lat, lng, accuracyM: null, capturedAt: at }];
  }
  // Only confident locations count as answered; approximate ones are re-taken on the next visit.
  if (located && exact) answers.location = { lat, lng, accuracyM: null };

  const rawStreet = text(row['Area / street (cleaned)']);
  const street = rawStreet in STREET_ALIASES ? STREET_ALIASES[rawStreet] : rawStreet;
  if (street) answers.street = street;
  if (text(row.Landmark)) answers.landmark = text(row.Landmark);

  const category = text(row['Category (cleaned)']);
  const residential = RESIDENTIAL_CATEGORIES.includes(category);
  answers.kind = residential ? forms.RESIDENTIAL : 'Shop / commercial';
  if (!residential && category) {
    if (field('businessType').options.includes(category)) answers.businessType = category;
    else (answers.businessType = forms.OTHER), (answers.businessType__other = category);
  }
  const name = text(row['Establishment (as entered)']);
  if (name) answers.shopName = name;
  if (text(row['Name on signboard (if different)'])) notes.push(`Signboard reads "${text(row['Name on signboard (if different)'])}"`);

  const waste = Object.entries(WASTE_COLUMNS).filter(([col]) => text(row[col]) === 'Yes').map(([, v]) => v);
  if (text(row['Other waste']) === 'Yes') notes.push('Old answer: other waste type (no detail)');
  if (waste.length) answers.wasteTypes = waste;

  const band = text(row['Quantity band']);
  if (field('quantityPerDay').options.includes(band)) answers.quantityPerDay = band;
  else if (band) notes.push(`Old quantity answer: ${band}`);

  const disposal = text(row['Disposal method']);
  const vendor = text(row['Vendor name']);
  // The workbook holds the old single "who takes the waste" answer; upgradeAnswers maps it onto
  // the collector (GBA or private) and the optional other ways the waste is handled.
  const mapped = disposal && disposal !== forms.OTHER ? forms.upgradeAnswers(form.id, { disposalMethod: disposal }) : {};
  Object.assign(answers, mapped);
  if (disposal && !Object.keys(mapped).length) notes.push(`Old disposal answer: ${disposal} (no detail)`);
  if (answers.collectorType === 'Private vendor') {
    if (forms.KNOWN_VENDORS.includes(vendor)) answers.vendorName = vendor;
    else if (/^don.?t know$/i.test(vendor)) answers.vendorName = forms.NA;
    else if (vendor) (answers.vendorName = forms.OTHER), (answers.vendorName__other = vendor);
    const phone = text(row['Vendor phone']).replace(/\D/g, '').slice(-10);
    if (/^[6-9]\d{9}$/.test(phone)) answers.vendorPhone = phone;
  } else if (vendor) {
    notes.push(`Collector recorded as "${vendor}"`);
  }

  const frequency = text(row['Collection frequency']);
  if (field('collectionFrequency').options.includes(frequency)) answers.collectionFrequency = frequency;
  const segregation = text(row.Segregation);
  if (field('segregation').options.includes(segregation)) answers.segregation = segregation;
  if (text(row.Remarks)) answers.remarks = text(row.Remarks);
  if (text(row['Data issues'])) notes.push(text(row['Data issues']));

  // Anything still unanswered, or not valid under the current form, is listed as missing.
  const { errors, clean } = forms.validateAnswers(form, answers);
  return {
    answers: clean,
    missing: form.fields.filter((f) => errors[f.id]).map((f) => f.id),
    location: located ? { lat, lng, accuracyM: null } : null,
    locationNote: exact ? null : confidence ? `Approximate (${confidence.toLowerCase()})` : 'Approximate',
    importNotes: notes.join('. ') || null,
    at,
  };
}

const rows = await readXlsxFile(file, { sheet: 'Clean Data' });
const [header, ...body] = rows;
const records = body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]]))).filter((r) => /^KWG-\d+$/.test(text(r.ID)));
console.log(`${records.length} rows in ${file}`);

initializeApp({ projectId });
const db = getFirestore('trace');
const col = db.collection('trace_reports');
let written = 0;
let skipped = 0;
const missingCounts = {};
let batch = db.batch();
for (const row of records) {
  const id = `gform_${text(row.ID)}`;
  const r = toReport(row);
  for (const m of r.missing) missingCounts[m] = (missingCounts[m] ?? 0) + 1;
  if (dryRun) continue;
  const ref = col.doc(id);
  if (!force && (await ref.get()).exists) {
    skipped += 1;
    continue;
  }
  batch.set(ref, {
    formId: form.id,
    formVersion: 1,
    formTitle: form.title,
    title: r.answers.shopName ?? null,
    ward: WARD,
    organization: 'Google Form (before the app)',
    profileRole: 'supervisor',
    answers: r.answers,
    missing: r.missing,
    photoPaths: [],
    location: r.location,
    locationNote: r.locationNote,
    date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(r.at)),
    startedAt: r.at,
    submittedBy: 'google-form-import',
    submittedByName: text(row.Supervisor) || 'Unknown',
    submittedByEmail: null,
    submittedAt: Timestamp.fromMillis(r.at),
    source: 'google-form',
    legacyId: text(row.ID),
    importNotes: r.importNotes,
  });
  written += 1;
  if (written % 400 === 0) (await batch.commit(), (batch = db.batch()));
}
if (!dryRun) await batch.commit();

const complete = records.length - records.filter((row) => toReport(row).missing.length).length;
console.log(dryRun ? 'Dry run: nothing written.' : `Imported ${written}, skipped ${skipped} already imported (use --force to overwrite).`);
console.log(`${complete} of ${records.length} have every required answer. Still missing:`);
for (const [id, n] of Object.entries(missingCounts).sort((a, b) => b[1] - a[1])) console.log(`  ${field(id)?.label ?? id}: ${n}`);
