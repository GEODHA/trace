// End-to-end check against the Firebase emulators: roles, rules, functions and the edit window.
// Usage: start the emulators (npm run emulators), then: node scripts/smoke-test.mjs
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, collection, query, where, setDoc } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { connectStorageEmulator, getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { projectId as PROJECT, traceBucket } from './project.mjs';

// Admin access to the emulators, to stand in for the Geodha app and to look behind the rules.
process.env.FIRESTORE_EMULATOR_HOST ??= 'localhost:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= 'localhost:9099';
const adminRequire = createRequire(new URL('../firebase/functions/package.json', import.meta.url));
const adminApp = adminRequire('firebase-admin/app').initializeApp({ projectId: PROJECT }, 'smoke-admin');
const adminAuth = adminRequire('firebase-admin/auth').getAuth(adminApp);
const { getFirestore: adminFirestore } = adminRequire('firebase-admin/firestore');
const geodhaUsers = adminFirestore(adminApp).collection('users');
const traceStaff = adminFirestore(adminApp, 'trace').collection('trace_staff');
const staffOf = async (uid) => (await traceStaff.doc(uid).get()).data();
async function eventually(read, ok, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 300))) if (ok(await read())) return true;
  return false;
}

const config = { apiKey: 'emulator-key', projectId: PROJECT, authDomain: `${PROJECT}.firebaseapp.com`, storageBucket: traceBucket };
const stamp = Date.now().toString(36);
const emailFor = (name) => `${name}-${stamp}@test.dev`;

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function client(name, { create = true } = {}) {
  const app = initializeApp(config, `${name}-${Math.random()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  const db = getFirestore(app, 'trace');
  connectFirestoreEmulator(db, 'localhost', 8080);
  const storage = getStorage(app, `gs://${traceBucket}`);
  connectStorageEmulator(storage, 'localhost', 9199);
  const fns = getFunctions(app, 'asia-south1');
  connectFunctionsEmulator(fns, 'localhost', 5001);
  if (create) await createUserWithEmailAndPassword(auth, emailFor(name), 'password123');
  const call = (fn, data) => httpsCallable(fns, fn)(data).then((r) => r.data);
  return { app, auth, db, storage, call, uid: auth.currentUser?.uid };
}

async function expectError(name, promise, match) {
  try {
    await promise;
    check(name, false, 'expected an error but it succeeded');
  } catch (e) {
    const text = `${e.code ?? ''} ${e.message ?? ''}`;
    check(name, !match || match.test(text), text.trim());
  }
}

async function canRead(promise) {
  try {
    await promise;
    return true;
  } catch {
    return false;
  }
}

function istToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}
function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const admin = await client('admin');
const sup = await client('sup');
const sup2 = await client('sup2');
const viewer = await client('viewer');
const nobody = await client('nobody');

execFileSync('node', ['scripts/bootstrap.mjs', emailFor('admin'), 'Admin Test'], {
  env: {
    ...process.env,
    FIRESTORE_EMULATOR_HOST: 'localhost:8080',
    FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099',
    GCLOUD_PROJECT: PROJECT,
  },
  stdio: 'inherit',
});
await admin.auth.currentUser.getIdToken(true);

// ---- Access without a role ----
await expectError('user without a role cannot call admin functions', nobody.call('traceSetGeneratorTypes', { types: ['X'] }), /permission/);
check('user without a role cannot read routes', !(await canRead(getDocs(collection(nobody.db, 'trace_routes')))));

// ---- Super admin setup ----
// Geodha profiles, as the Geodha app writes them.
await geodhaUsers.doc(sup.uid).set({ username: 'sup_one', displayName: 'sup_one', profile: { city: 'Bengaluru', avatar: 'https://example.com/a.png' } });
await geodhaUsers.doc(sup2.uid).set({ username: 'sup_two', profile: {} });

const newEmail = emailFor('newbie');
const added = await admin.call('traceSetStaff', { email: newEmail, role: 'supervisor', active: true });
const newUser = await adminAuth.getUserByEmail(newEmail).catch(() => null);
check('adding an email with no account creates the account', added.accountCreated === true && newUser?.uid === added.uid);
check('creating an account does not create a Geodha profile', !(await geodhaUsers.doc(added.uid).get()).exists);
check('a new person without a name or profile is named from their email', (await staffOf(added.uid))?.name === newEmail.split('@')[0]);
await expectError(
  'an unknown email cannot be added as inactive',
  admin.call('traceSetStaff', { email: 'missing@test.dev', role: 'supervisor', active: false }),
  /No account/,
);

const supAdded = await admin.call('traceSetStaff', { email: emailFor('sup'), name: 'Supervisor One', role: 'supervisor', active: true });
check('adding an existing account does not create another', supAdded.accountCreated === false && supAdded.uid === sup.uid);
const supStaff = await staffOf(sup.uid);
check('the Geodha profile is copied to the staff record', supStaff?.geodha?.username === 'sup_one' && supStaff.geodha.city === 'Bengaluru');
check('a typed name is kept over the Geodha username', supStaff?.name === 'Supervisor One');
await admin.call('traceSetStaff', { email: emailFor('sup2'), role: 'supervisor', active: true });
check('a blank name falls back to the Geodha username', (await staffOf(sup2.uid))?.name === 'sup_two');

await geodhaUsers.doc(sup.uid).set({ profile: { city: 'Mysuru' } }, { merge: true });
check(
  'a Geodha profile edit reaches the Trace staff record',
  await eventually(() => staffOf(sup.uid), (s) => s?.geodha?.city === 'Mysuru'),
);
check('Trace did not change the Geodha profile', (await geodhaUsers.doc(sup.uid).get()).data()?.username === 'sup_one');
await admin.call('traceSetStaff', { email: emailFor('viewer'), name: 'Viewer', role: 'viewer', active: true });
await expectError(
  'super admin cannot remove their own access',
  admin.call('traceSetStaff', { email: emailFor('admin'), name: 'Admin', role: 'viewer', active: true }),
  /own super admin/,
);
for (const c of [sup, sup2, viewer]) await c.auth.currentUser.getIdToken(true);

// Another app replacing the claims on the shared account drops traceRole; Trace restores it.
await adminAuth.setCustomUserClaims(sup.uid, { otherApp: true });
const restored = await sup.call('traceRestoreRole', {});
const claims = (await sup.auth.currentUser.getIdTokenResult(true)).claims;
check('a lost role is restored from the staff record', restored.role === 'supervisor' && claims.traceRole === 'supervisor');
check("restoring the role keeps the other app's claims", claims.otherApp === true);
check('restoring gives nothing to someone who is not staff', (await nobody.call('traceRestoreRole', {})).role === null);

await admin.call('traceUpsertVehicle', { number: 'ka 03 ag 3182', driverName: 'Ravi', driverPhone: '9876543210', active: true });
const vehicle = await getDoc(doc(admin.db, 'trace_vehicles', 'KA03AG3182'));
check(
  'vehicle number is normalised and merged with the seeded one',
  vehicle.data()?.number === 'KA 03 AG 3182' && vehicle.data()?.driverName === 'Ravi',
);

const { id: routeA } = await admin.call('traceUpsertRoute', {
  name: 'Route A',
  zone: 'East',
  wardNumber: '150',
  wardName: 'Bellandur',
  supervisorUid: sup.uid,
  vehicleIds: ['KA03AG3182'],
  linkWorkers: ['Lakshmi', 'Manjula'],
  generators: { Households: 420, 'Shops / Commercial': 35 },
  active: true,
});
const { id: routeB } = await admin.call('traceUpsertRoute', {
  name: 'Route B',
  supervisorUid: sup2.uid,
  vehicleIds: [],
  linkWorkers: [],
  generators: {},
  active: true,
});
check('super admin created two routes', !!routeA && !!routeB);
await expectError(
  'a viewer cannot be made a route supervisor',
  admin.call('traceUpsertRoute', { name: 'Bad', supervisorUid: viewer.uid, vehicleIds: [], linkWorkers: [], generators: {}, active: true }),
  /not an active supervisor/,
);

// ---- Rules: reads ----
const supRoutes = await getDocs(query(collection(sup.db, 'trace_routes'), where('supervisorUid', '==', sup.uid)));
check('supervisor sees only their own route', supRoutes.size === 1 && supRoutes.docs[0].id === routeA);
check("supervisor cannot read another supervisor's route", !(await canRead(getDoc(doc(sup.db, 'trace_routes', routeB)))));
check('supervisor cannot list all staff', !(await canRead(getDocs(collection(sup.db, 'trace_staff')))));
check('viewer can list all routes', (await getDocs(collection(viewer.db, 'trace_routes'))).size >= 2);
check('nobody can write Firestore directly', !(await canRead(setDoc(doc(admin.db, 'trace_routes', 'hack'), { name: 'x' }))));

// ---- Daily entries and the edit window ----
const today = istToday();
await sup.call('traceSaveDailyEntry', { routeId: routeA, date: today, wetKg: 120.5, dryKg: 40, rejectKg: 8, comment: 'Truck late' });
const entry = await getDoc(doc(sup.db, 'trace_daily_entries', `${routeA}_${today}`));
check("supervisor saved today's entry", entry.data()?.wetKg === 120.5 && entry.data()?.updatedByName === 'Supervisor One');
await sup.call('traceSaveDailyEntry', { routeId: routeA, date: today, wetKg: 130, dryKg: 40, rejectKg: 8 });
check('saving again updates the same entry', (await getDoc(doc(sup.db, 'trace_daily_entries', `${routeA}_${today}`))).data()?.wetKg === 130);
await sup.call('traceSaveDailyEntry', { routeId: routeA, date: addDays(today, -2), wetKg: 0, dryKg: 0, rejectKg: 0 });
check('supervisor can back-fill 2 days ago', true);
await expectError(
  'supervisor cannot enter 3 days back',
  sup.call('traceSaveDailyEntry', { routeId: routeA, date: addDays(today, -3), wetKg: 1, dryKg: 1, rejectKg: 1 }),
  /editing window/,
);
await expectError(
  'nobody can enter a future date',
  admin.call('traceSaveDailyEntry', { routeId: routeA, date: addDays(today, 1), wetKg: 1, dryKg: 1, rejectKg: 1 }),
  /future/,
);
await admin.call('traceSaveDailyEntry', { routeId: routeA, date: addDays(today, -30), wetKg: 5, dryKg: 5, rejectKg: 5 });
check('super admin can edit an old date', true);
await expectError(
  'supervisor cannot enter data for another route',
  sup.call('traceSaveDailyEntry', { routeId: routeB, date: today, wetKg: 1, dryKg: 1, rejectKg: 1 }),
  /not assigned/,
);
await expectError(
  'negative quantities are rejected',
  sup.call('traceSaveDailyEntry', { routeId: routeA, date: today, wetKg: -1, dryKg: 0, rejectKg: 0 }),
  /negative/,
);
await expectError(
  'viewer cannot enter data',
  viewer.call('traceSaveDailyEntry', { routeId: routeA, date: today, wetKg: 1, dryKg: 1, rejectKg: 1 }),
  /permission/,
);
check("supervisor 2 cannot read route A's entry", !(await canRead(getDoc(doc(sup2.db, 'trace_daily_entries', `${routeA}_${today}`)))));
check('supervisor can open a day with nothing saved', await canRead(getDoc(doc(sup.db, 'trace_daily_entries', `${routeA}_2020-01-01`))));

// ---- Blackspots ----
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const photoPath = `blackspots/${sup.uid}/${today}/test.jpg`;
await uploadBytes(ref(sup.storage, photoPath), jpeg, { contentType: 'image/jpeg' });
check('supervisor uploads a photo to their own folder', true);
check(
  "supervisor cannot upload into someone else's folder",
  !(await canRead(uploadBytes(ref(sup.storage, `blackspots/${sup2.uid}/${today}/x.jpg`), jpeg, { contentType: 'image/jpeg' }))),
);
check(
  'viewer cannot upload photos',
  !(await canRead(uploadBytes(ref(viewer.storage, `blackspots/${viewer.uid}/${today}/x.jpg`), jpeg, { contentType: 'image/jpeg' }))),
);
const { id: spotId } = await sup.call('traceAddBlackspot', {
  routeId: routeA,
  date: today,
  photoPath,
  lat: 12.9259,
  lng: 77.6766,
  accuracyM: 8,
  locationSource: 'device',
  capturedAt: Date.now(),
  approxQtyKg: 50,
  comment: 'Near the lake',
});
check('supervisor added a geotagged blackspot', !!spotId);
await expectError(
  'a blackspot must use a photo the supervisor uploaded',
  sup2.call('traceAddBlackspot', {
    routeId: routeB,
    date: today,
    photoPath,
    lat: 12.9,
    lng: 77.6,
    locationSource: 'device',
    capturedAt: Date.now(),
  }),
  /your folder/,
);
const supSpots = await getDocs(query(collection(sup.db, 'trace_blackspots'), where('supervisorUid', '==', sup.uid), where('date', '==', today)));
check('supervisor lists their blackspots for the day', supSpots.size === 1);
await expectError('another supervisor cannot delete it', sup2.call('traceDeleteBlackspot', { id: spotId }), /only delete/);

// ---- Households ----
await expectError(
  'an available household needs owner and citizen details',
  sup.call('traceSaveHousehold', {
    routeId: routeA,
    status: 'available',
    linkWorkerName: 'Lakshmi',
    vehicleId: 'KA03AG3182',
    address: '#12, 4th Main',
    lat: 12.92,
    lng: 77.67,
  }),
  /required/,
);
await expectError(
  "link worker must be from the route's list",
  sup.call('traceSaveHousehold', {
    routeId: routeA,
    status: 'locked',
    linkWorkerName: 'Someone',
    vehicleId: 'KA03AG3182',
    address: '#12, 4th Main',
    lat: 12.92,
    lng: 77.67,
  }),
  /link worker/,
);
const first = await sup.call('traceSaveHousehold', {
  routeId: routeA,
  bbmpCode: `E-150/${stamp}`,
  status: 'available',
  linkWorkerName: 'Lakshmi',
  vehicleId: 'KA03AG3182',
  ownerName: 'Ramesh',
  ownerMobile: '9876500000',
  citizenName: 'Sita',
  citizenMobile: '9876511111',
  address: '#1234/4th Main, 1st Cross, Balaji Layout',
  lat: 12.9201,
  lng: 77.6702,
  accuracyM: 6,
});
check('available household saved', first.isRevisit === false && first.visitCount === 1);
const again = await sup.call('traceSaveHousehold', {
  routeId: routeA,
  bbmpCode: `e-150 ${stamp}`,
  status: 'locked',
  linkWorkerName: 'Manjula',
  vehicleId: 'KA03AG3182',
  address: '#1234/4th Main, 1st Cross, Balaji Layout',
  lat: 12.9201,
  lng: 77.6702,
});
const hh = (await getDoc(doc(viewer.db, 'trace_households', first.id))).data();
check('same BBMP code updates the household instead of duplicating it', again.id === first.id && again.visitCount === 2);
check(
  'a locked revisit keeps the earlier owner and citizen details',
  hh?.status === 'locked' && hh?.ownerMobile === '9876500000' && hh?.citizenName === 'Sita',
);
check('visit history is kept', (await getDocs(collection(viewer.db, 'trace_households', first.id, 'visits'))).size === 2);
check('supervisor 2 cannot read that household', !(await canRead(getDoc(doc(sup2.db, 'trace_households', first.id)))));
check(
  'supervisor reads households they visited',
  (await getDocs(query(collection(sup.db, 'trace_households'), where('visitorUids', 'array-contains', sup.uid)))).size === 1,
);

// ---- Removing access ----
await admin.call('traceSetStaff', { email: emailFor('sup2'), name: 'Supervisor Two', role: 'supervisor', active: false });
await expectError(
  'a removed supervisor is blocked even with an old token',
  sup2.call('traceSaveDailyEntry', { routeId: routeB, date: today, wetKg: 1, dryKg: 1, rejectKg: 1 }),
  /access has changed/,
);
await sup2.auth.currentUser.getIdToken(true);
check(
  'after token refresh the removed supervisor has no role',
  (await sup2.auth.currentUser.getIdTokenResult()).claims.traceRole === undefined,
);

await sup.call('traceDeleteBlackspot', { id: spotId });
check('supervisor deleted their own blackspot', !(await getDoc(doc(admin.db, 'trace_blackspots', spotId))).exists());

// ---- Field reporting: profiles, reports and admin approval ----
const field = await client('field');
const field2 = await client('field2');
const boss = await client('boss');
const checker = await client('checker');
const clientId = () => crypto.randomUUID();
const upload = (c, path) => uploadBytes(ref(c.storage, path), jpeg, { contentType: 'image/jpeg' });
const at = { lat: 12.9121, lng: 77.6446, accuracyM: 8 };

await expectError(
  'a report needs a profile first',
  field.call('traceSubmitReport', { formId: 'commercial-generator', clientId: clientId(), ward: '174', startedAt: Date.now(), answers: {} }),
  /profile/,
);
await expectError('a profile needs a pilot ward', field.call('traceSaveProfile', { name: 'Field One', ward: '999', organization: 'Saahas', role: 'supervisor' }), /ward/i);
const fieldProfile = await field.call('traceSaveProfile', { name: 'Field One', ward: '174', organization: 'SRI ANNAPOORNESWARI ASSOCIATES', role: 'supervisor' });
check('choosing Supervisor asks for approval', fieldProfile.supervisorStatus === 'pending' && fieldProfile.adminStatus === null);
await field2.call('traceSaveProfile', { name: 'Link Worker', ward: 'gba-131', organization: 'Saahas', role: 'link_worker' });
check('a field user reads their own profile', (await getDoc(doc(field.db, 'trace_profiles', field.uid))).data()?.ward === '174');
check('a field user cannot read another profile', !(await canRead(getDoc(doc(field.db, 'trace_profiles', field2.uid)))));

const draft = clientId();
const reportPhoto = `reports/${field.uid}/${draft}/p1.jpg`;
check('a field user uploads a report photo to their own folder', await canRead(upload(field, reportPhoto)));
check('a field user cannot upload into another folder', !(await canRead(upload(field, `reports/${field2.uid}/${draft}/p1.jpg`))));

const commercial = (answers, id = draft) => field.call('traceSubmitReport', { formId: 'commercial-generator', clientId: id, ward: '174', startedAt: Date.now() - 60000, answers });
const photo = { path: reportPhoto, ...at, capturedAt: Date.now() };
const good = {
  shopPhoto: [photo],
  location: at,
  street: '27th Main',
  landmark: 'Near BDA Complex',
  kind: 'Shop / commercial',
  shopName: 'Sri Ganesha Stores',
  businessType: 'Grocery / Kirana',
  wasteTypes: ['Wet / organic', 'Dry waste (paper, plastic, cardboard, metal, glass, etc)'],
  quantityPerDay: '2 to 5 kg',
  collectorType: 'GBA',
  vendorName: 'N.A.',
  vendorPhoneNA: ['N.A.'],
  units: 12,
  ownerName: 'Ramesh',
  ownerPhone: '9876543210',
  collectionFrequency: 'Daily',
  segregation: "Don't know",
};
const { shopPhoto: _photo, ...noPhoto } = good;
await expectError('the shop photo is required', commercial(noPhoto), /photo/i);
await expectError('collection questions are required on a new report', commercial({ ...good, segregation: '' }), /segregated/i);
await expectError('owner contact is needed unless marked N.A.', commercial({ ...good, ownerPhone: '' }), /owner/i);
await expectError('a private vendor needs a phone unless marked N.A.', commercial({ ...good, collectorType: 'Private vendor', vendorName: 'Naveen', vendorPhoneNA: [] }), /vendor phone/i);
await expectError('a shop name is needed unless there is no signboard', commercial({ ...good, shopName: '' }), /signboard/i);
const unnamed = clientId();
await upload(field, `reports/${field.uid}/${unnamed}/p.jpg`);
const noName = { ...good, shopName: '', noSignboard: ['No signboard'], shopPhoto: [{ ...photo, path: `reports/${field.uid}/${unnamed}/p.jpg` }] };
check('"No signboard" stands in for the name', !!(await commercial(noName, unnamed)).id);
await expectError(
  'a photo from another draft is refused',
  commercial({ ...good, shopPhoto: [{ ...photo, path: `reports/${field.uid}/other-draft-0000/p1.jpg` }] }),
  /uploaded/,
);
await expectError('"Other" needs a description', commercial({ ...good, businessType: 'Other' }), /Other/);
await expectError('an apartment needs its number of flats', commercial({ ...good, kind: 'Apartment / PG / residential', composting: 'No', units: undefined }), /flats/i);
const sent = await commercial(good);
const resent = await commercial(good);
const report = (await getDoc(doc(field.db, 'trace_reports', sent.id))).data();
check('a commercial survey is saved', report?.formId === 'commercial-generator' && report?.title === 'Sri Ganesha Stores' && report?.location?.lat === at.lat && report?.missing?.length === 0);
check('profile details are recorded on the report', report?.submittedByName === 'Field One' && report?.organization === 'SRI ANNAPOORNESWARI ASSOCIATES');
check('a hidden question is not saved', report?.answers.units === undefined);
check('resubmitting the same draft does not duplicate it', resent.id === sent.id);

const building = (answers) => field2.call('traceSubmitReport', { formId: 'building-owner', clientId: clientId(), ward: 'gba-131', startedAt: Date.now(), answers });
const house = { location: at, status: 'Available', linkWorker: 'Link Worker', autoNumber: 'KA 03 AG 3182' };
await expectError('an available building needs owner and citizen details', building(house), /required/);
await expectError('the auto must be from the list', building({ ...house, status: 'Locked', autoNumber: 'KA 00 XX 0000' }), /Choose/);
const locked = await building({ ...house, status: 'Locked' });
check('a locked building is saved without owner details', !!locked.id);
await expectError('mobile numbers are checked', building({ ...house, ownerName: 'A', ownerMobile: '12345', citizenName: 'B', citizenMobile: '9876543210' }), /mobile/);

check("a field user cannot read another person's building survey", !(await canRead(getDoc(doc(field.db, 'trace_reports', locked.id)))));
check('a field user cannot list all reports', !(await canRead(getDocs(collection(field.db, 'trace_reports')))));
check('a viewer reads all reports', (await getDocs(query(collection(viewer.db, 'trace_reports'), where('date', '==', istToday())))).size >= 2);

const { adminStatus } = await boss.call('traceSaveProfile', { name: 'Contractor Admin', ward: '189', organization: 'SRI ANNAPOORNESWARI ASSOCIATES', role: 'admin' });
check('choosing Admin asks for approval', adminStatus === 'pending');
check('a pending admin cannot read reports', !(await canRead(getDocs(collection(boss.db, 'trace_reports')))));
await expectError('only a super admin approves', field.call('traceDecideAdmin', { uid: boss.uid, approve: true }), /permission/);
await admin.call('traceDecideAdmin', { uid: boss.uid, approve: true });
await boss.auth.currentUser.getIdToken(true);
check('an approved admin reads all reports', (await getDocs(query(collection(boss.db, 'trace_reports'), where('date', '==', istToday())))).size >= 2);
check('an approved admin sees report photos', await canRead(getDownloadURL(ref(boss.storage, reportPhoto))));
await admin.call('traceDecideAdmin', { uid: boss.uid, approve: false });
await boss.auth.currentUser.getIdToken(true);
check('removing admin access stops reads', !(await canRead(getDocs(collection(boss.db, 'trace_reports')))));

// ---- Importing the Google Form responses, and completing reports ----
const xlsx = process.env.IMPORT_XLSX;
if (xlsx) {
  execFileSync('node', ['scripts/import-commercial.mjs', xlsx], { env: { ...process.env, GCLOUD_PROJECT: PROJECT }, stdio: 'inherit' });
  const imported = (await getDoc(doc(viewer.db, 'trace_reports', 'gform_KWG-002'))).data();
  check('imported entries keep their old ID, supervisor and Drive photo', imported?.legacyId === 'KWG-002' && imported?.submittedByName === 'Bharath' && imported?.answers.shopPhoto?.[0]?.url?.includes('drive.google.com'));
  const untouched = (await getDoc(doc(viewer.db, 'trace_reports', 'gform_KWG-003'))).data();
  check('imported entries list what is missing', untouched?.missing.includes('vendorName') && untouched?.missing.includes('segregation'));
  const again = execFileSync('node', ['scripts/import-commercial.mjs', xlsx], { env: { ...process.env, GCLOUD_PROJECT: PROJECT } }).toString();
  check('importing again skips entries already there', /Imported 0, skipped 217/.test(again));
}

// ---- Completing shared survey entries: approved supervisors (and admins) only ----
const wardEntries = (c) => getDocs(query(collection(c.db, 'trace_reports'), where('formId', '==', 'commercial-generator'), where('ward', '==', '174')));
const editId = clientId();
const update = (answers, reportId = sent.id, c = checker) => c.call('traceUpdateReport', { reportId, clientId: editId, ward: '174', answers });
const completeClaim = async (c) => (await c.auth.currentUser.getIdTokenResult(true)).claims.traceComplete === true;

check('an unapproved supervisor cannot list shared survey entries', !(await canRead(wardEntries(field))));
check('a link worker cannot list shared survey entries', !(await canRead(wardEntries(field2))));
check('an unapproved supervisor still reads their own report', (await getDoc(doc(field.db, 'trace_reports', sent.id))).exists());
check(
  'an unapproved supervisor still lists their own reports',
  (await getDocs(query(collection(field.db, 'trace_reports'), where('submittedBy', '==', field.uid)))).docs.some((d) => d.id === sent.id),
);
await expectError('an unapproved supervisor cannot update a report', update(report.answers, sent.id, field), /approval/);
await expectError('a link worker cannot update a report', update(report.answers, sent.id, field2), /approval/);
check('an unapproved supervisor has no Complete claim', !(await completeClaim(field)));

const checkerProfile = await checker.call('traceSaveProfile', { name: 'Survey Supervisor', ward: '174', organization: 'Saahas', role: 'supervisor' });
check('a new supervisor waits for approval', checkerProfile.supervisorStatus === 'pending');
await expectError('only a super admin approves supervisors', field.call('traceDecideAdmin', { uid: checker.uid, approve: true, access: 'supervisor' }), /permission/);
await adminAuth.setCustomUserClaims(checker.uid, { otherApp: true });
await admin.call('traceDecideAdmin', { uid: checker.uid, approve: true, access: 'supervisor' });
const checkerClaims = (await checker.auth.currentUser.getIdTokenResult(true)).claims;
check("approving a supervisor merges the claim, keeping the other app's claims", checkerClaims.traceComplete === true && checkerClaims.otherApp === true);
check('approving a supervisor does not give a Trace role', checkerClaims.traceRole === undefined);
check('an approved supervisor reads their profile as approved', (await getDoc(doc(checker.db, 'trace_profiles', checker.uid))).data()?.supervisorStatus === 'approved');
const wardList = await wardEntries(checker);
check("an approved supervisor lists their ward's commercial survey entries", wardList.docs.some((d) => d.id === sent.id));
check('an approved supervisor cannot list all reports', !(await canRead(getDocs(collection(checker.db, 'trace_reports')))));
check('building surveys stay private to whoever made them', !(await canRead(getDocs(query(collection(checker.db, 'trace_reports'), where('formId', '==', 'building-owner'))))));
check('saving the profile again keeps the approval', (await checker.call('traceSaveProfile', { name: 'Survey Supervisor', ward: '174', organization: 'Saahas', role: 'supervisor' })).supervisorStatus === 'approved');

// Geodha replacing the claims loses traceComplete; restoring puts it back from the profile.
await adminAuth.setCustomUserClaims(checker.uid, { otherApp: true });
const restoredComplete = await checker.call('traceRestoreRole', {});
check('a lost Complete claim is restored from the profile', restoredComplete.canComplete === true && (await completeClaim(checker)));

// Approved admins may complete too: an unchanged update saves nothing.
await admin.call('traceDecideAdmin', { uid: boss.uid, approve: true });
check('an approved admin gets the Complete claim', await completeClaim(boss));
check('an approved admin may use Complete', (await update(report.answers, sent.id, boss)).changed === 0);
await admin.call('traceDecideAdmin', { uid: boss.uid, approve: false });
check('removing admin access removes the Complete claim', !(await completeClaim(boss)));
await expectError('a removed admin cannot update a report', update(report.answers, sent.id, boss), /approval/);
const partial = await update({ ...report.answers, segregation: undefined, collectionFrequency: 'Alternate days' });
const updated = (await getDoc(doc(viewer.db, 'trace_reports', sent.id))).data();
check('another field user can complete or correct a report', partial.changed === 2 && updated?.answers.collectionFrequency === 'Alternate days');
check('an update may leave questions blank, which stay on the missing list', updated?.missing.includes('segregation') && updated?.updatedByName === 'Survey Supervisor');
check('the existing photo is kept on update', updated?.answers.shopPhoto?.[0]?.path === reportPhoto);
const history = await getDocs(collection(viewer.db, 'trace_reports', sent.id, 'edits'));
check('each update is kept in the history', history.size === 1 && history.docs[0].data().changed.collectionFrequency.from === 'Daily');
await expectError('updates are still checked', update({ ...updated.answers, vendorPhone: '123', collectorType: 'Private vendor' }), /vendor phone/i);
await expectError(
  "an update cannot pull in someone else's photo",
  update({ ...updated.answers, shopPhoto: [{ ...photo, path: `reports/${field.uid}/${clientId()}/x.jpg` }] }),
  /uploaded/,
);
await expectError('building surveys cannot be edited', update({ status: 'Vacant' }, locked.id), /cannot be changed/);
if (xlsx) {
  const legacy = (await getDoc(doc(viewer.db, 'trace_reports', 'gform_KWG-002'))).data();
  const fixed = await update({ ...legacy.answers, vendorName: 'Naveen', location: at }, 'gform_KWG-002');
  const after = (await getDoc(doc(viewer.db, 'trace_reports', 'gform_KWG-002'))).data();
  check('an imported entry is completed, keeping its Drive photo', !fixed.missing.includes('vendorName') && after?.answers.shopPhoto?.[0]?.url === legacy.answers.shopPhoto[0].url);
}

// ---- Mixed Waste Report and the house registry ----
// Only super admins may use the form while it is tried out (superAdminOnly in forms.ts).
const chief = await client('chief');
await admin.call('traceSetStaff', { email: emailFor('chief'), name: 'Chief Tester', role: 'super_admin', active: true });
await chief.auth.currentUser.getIdToken(true);
await admin.call('traceSaveProfile', { name: 'Admin Test', ward: '174', organization: 'Saahas', role: 'link_worker' });
await chief.call('traceSaveProfile', { name: 'Chief Tester', ward: '174', organization: 'Saahas', role: 'link_worker' });
const traceHouses = adminFirestore(adminApp, 'trace').collection('trace_houses');
const houseOf = async (id) => (await traceHouses.doc(id).get()).data();
// Every report carries a live photo of the waste, uploaded into the draft's folder (once: uploads cannot be replaced).
const violation = async (c, answers, id = clientId(), ward = '174') => {
  if (!('wastePhoto' in answers)) {
    const path = `reports/${c.uid}/${id}/waste.jpg`;
    await upload(c, path).catch(() => {});
    const where = answers.location ?? spot;
    answers = { wastePhoto: [{ path, lat: where.lat, lng: where.lng, accuracyM: 5, capturedAt: Date.now() }], ...answers };
  }
  return c.call('traceSubmitReport', { formId: 'waste-violation', clientId: id, ward, startedAt: Date.now(), answers });
};
const nearby = (c, where, ward = '174') => c.call('traceNearbyHouses', { ward, lat: where.lat, lng: where.lng }).then((r) => r.houses);
const spot = { lat: 12.92, lng: 77.65, accuracyM: 6 };
const nearSpot = { lat: 12.92005, lng: 77.65003, accuracyM: 6 }; // about 6 m away
const vehicleNumber = 'KA 03 AG 3182';
const newHouse = {
  location: spot,
  house: { id: 'new' },
  buildingType: 'Multi-storey building',
  families: 6,
  address: '#12, 3rd Cross, HSR',
  ownerName: 'Ramesh K',
  ownerMobile: '9876543210',
  waste: 'Mixed waste',
  awareness: 'Yes',
  penalty: 'No',
  vehicleNumber,
};
await expectError('a new house needs its address', violation(admin, { ...newHouse, address: '' }), /address/i);
const noHouse = await violation(admin, { ...newHouse, house: undefined });
const noHouseDoc = (await getDoc(doc(admin.db, 'trace_reports', noHouse.id))).data();
check('without a house, house details are not saved and no house is registered', !noHouse.houseId && noHouseDoc?.answers.ownerName === undefined && noHouseDoc?.answers.families === undefined);
await expectError('a new house needs its number of families', violation(admin, { ...newHouse, families: undefined }), /families/i);
// A quick report is a live photo, mixed or segregated, and the location: no house needed.
const quick = await violation(admin, { location: { ...spot, source: 'map' }, waste: 'Mixed waste' });
const quickDoc = (await getDoc(doc(admin.db, 'trace_reports', quick.id))).data();
check('a quick report needs only the photo, the waste and the location', !!quick.id && !quickDoc?.houseId && quickDoc?.answers.wastePhoto?.length === 1);
check('a location pinned on the map is kept as such', quickDoc?.answers.location?.source === 'map' && quickDoc?.location?.lat === spot.lat);
check('a quick report with an address is listed by it', (await getDoc(doc(admin.db, 'trace_reports', (await violation(admin, { location: spot, waste: 'Segregated', address: '4th Main, HSR' })).id))).data()?.title === '4th Main, HSR');
await expectError('a quick report needs a photo of the waste', violation(admin, { location: spot, waste: 'Mixed waste', wastePhoto: [] }), /photo/i);
await expectError('a quick report says whether the waste is mixed', violation(admin, { location: spot }), /waste/i);

const vDraft = clientId();
const v1 = await violation(admin, newHouse, vDraft);
const v1again = await violation(admin, newHouse, vDraft);
let regHouse = await houseOf(v1.houseId);
check('a report on a new house registers it', regHouse?.label === 'Ramesh K · #12, 3rd Cross, HSR' && regHouse.families === 6 && regHouse.ownerMobile === '9876543210' && regHouse.ward === '174');
check('the report counts once, even when resent', v1again.id === v1.id && regHouse?.visits === 1 && regHouse.mixedCount === 1 && regHouse.awarenessCount === 1 && regHouse.penaltyCount === 0);
const v1doc = (await getDoc(doc(admin.db, 'trace_reports', v1.id))).data();
check('the report names its house', v1doc?.houseId === v1.houseId && v1doc?.title === regHouse.label && v1doc?.answers.house.label === regHouse.label);

const found = await nearby(chief, nearSpot);
const listed = found.find((x) => x.id === v1.houseId);
check('another super admin finds the house nearby, with its history', listed?.m <= 10 && listed.visits === 1 && listed.mixedCount === 1 && listed.families === 6);
check('the nearby list leaves out phone numbers', !JSON.stringify(found).includes('9876543210'));
check('houses farther than 50 m are not offered', !(await nearby(chief, { lat: 12.93, lng: 77.65 })).some((x) => x.id === v1.houseId));
check('houses in another ward are not offered', !(await nearby(chief, nearSpot, '175')).some((x) => x.id === v1.houseId));
await expectError('looking up houses needs a profile', nobody.call('traceNearbyHouses', { ward: '174', lat: spot.lat, lng: spot.lng }), /profile/);

const v2 = await violation(chief, { location: nearSpot, house: { id: v1.houseId, label: 'x' }, waste: 'Mixed waste', awareness: 'Yes', penalty: 'Yes', penaltyAmount: 500, vehicleNumber, ownerName: 'Ignored' });
regHouse = await houseOf(v1.houseId);
check(
  'a report on a registered house adds to its counts',
  v2.houseId === v1.houseId && regHouse.visits === 2 && regHouse.mixedCount === 2 && regHouse.awarenessCount === 2 && regHouse.penaltyCount === 1 && regHouse.penaltyTotal === 500 && regHouse.lastVisit.byName === 'Chief Tester',
);
const v2doc = (await getDoc(doc(chief.db, 'trace_reports', v2.id))).data();
check('new-house details are not saved for a registered house', v2doc?.answers.ownerName === undefined && v2doc?.answers.house.label === regHouse.label);
await violation(chief, { location: nearSpot, house: { id: v1.houseId }, waste: 'Segregated', awareness: 'No', penalty: 'Yes', penaltyAmount: 100, vehicleNumber });
regHouse = await houseOf(v1.houseId);
check('segregated waste is counted, and a penalty only goes with mixed waste', regHouse.visits === 3 && regHouse.segregatedCount === 1 && regHouse.penaltyCount === 1 && regHouse.lastVisit.waste === 'Segregated');
await expectError('an unknown house is refused', violation(chief, { location: spot, house: { id: 'nope' }, waste: 'Segregated', awareness: 'No', vehicleNumber }), /no longer registered/);

const fromSurvey = `bo_${locked.id}`;
check('a building survey is offered as a house', (await nearby(chief, at, 'gba-131')).some((x) => x.id === fromSurvey));
await violation(chief, { location: at, house: { id: fromSurvey }, waste: 'Mixed waste', awareness: 'No', penalty: 'No', vehicleNumber }, clientId(), 'gba-131');
const surveyed = await houseOf(fromSurvey);
check('picking a building survey registers it as a house', surveyed?.source === 'building-owner' && surveyed.sourceReportId === locked.id && surveyed.visits === 1 && surveyed.mixedCount === 1);
check('a registered survey is offered once', (await nearby(chief, at, 'gba-131')).filter((x) => x.id === fromSurvey).length === 1);

check('a field user cannot read the house registry', !(await canRead(getDoc(doc(field.db, 'trace_houses', v1.houseId)))));
check('a viewer cannot read the house registry while the form is tried out', !(await canRead(getDoc(doc(viewer.db, 'trace_houses', v1.houseId)))));
check('a super admin reads the house registry', (await getDoc(doc(chief.db, 'trace_houses', v1.houseId))).exists());
check("a field user cannot read someone else's mixed waste report", !(await canRead(getDoc(doc(field.db, 'trace_reports', v1.id)))));

await expectError(
  'a field user cannot submit the Mixed Waste Report yet',
  violation(field, { location: spot, waste: 'Mixed waste' }),
  /not available/,
);
await expectError('a viewer cannot submit the Mixed Waste Report yet', violation(boss, { location: spot, waste: 'Mixed waste' }), /not available|profile/);
await expectError('a field user cannot look up houses yet', nearby(field, spot), /not available/);
check('a field user still submits the other forms', !!(await building({ ...house, status: 'Vacant' })).id);
await deleteApp(chief.app);

// Removing supervisor access is enforced at once, before the token refreshes.
await admin.call('traceDecideAdmin', { uid: checker.uid, approve: false, access: 'supervisor' });
await expectError('a removed supervisor is refused at once by the function', update(report.answers), /approval/);
check('a removed supervisor is refused at once by the rules', !(await canRead(wardEntries(checker))));
const afterRemoval = (await checker.auth.currentUser.getIdTokenResult(true)).claims;
check("removing supervisor access clears only the Complete claim", afterRemoval.traceComplete === undefined && afterRemoval.otherApp === true);
check('a removed supervisor still reads their own profile', (await getDoc(doc(checker.db, 'trace_profiles', checker.uid))).data()?.supervisorStatus === 'rejected');

for (const c of [field, field2, boss, checker]) await deleteApp(c.app);
for (const c of [admin, sup, sup2, viewer, nobody]) await deleteApp(c.app);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
