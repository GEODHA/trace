// Every write goes through these callables; clients only read (see firebase/firestore.rules).
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type DocumentSnapshot } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, type FunctionsErrorCode } from 'firebase-functions/v2/https';
import type { z } from 'zod';
import * as forms from './shared/forms';
import * as s from './shared/schemas';

initializeApp();
// Trace's own data. Geodha's (default) database is only read, for user profiles.
const db = getFirestore('trace');
const geodhaDb = getFirestore();
const auth = getAuth();
// Set per project in firebase/functions/.env.<projectId>.
const bucket = () => getStorage().bucket(process.env.TRACE_BUCKET || `${process.env.GCLOUD_PROJECT}-trace`);
const now = () => FieldValue.serverTimestamp();
const created = (snap: DocumentSnapshot) => (snap.exists ? {} : { createdAt: now() });
const orNull = (value?: string | null) => value?.trim() || null;
function fail(code: FunctionsErrorCode, message: string): never {
  throw new HttpsError(code, message);
}

/** A callable restricted to the given roles; checks the live staff record, not only the token claim. */
function call<S extends z.ZodTypeAny>(
  roles: s.Role[],
  schema: S,
  handler: (ctx: { uid: string; role: s.Role; name: string; data: z.infer<S> }) => Promise<unknown>,
) {
  return onCall({ region: 'asia-south1' }, async (req) => {
    if (!req.auth) fail('unauthenticated', 'Please sign in.');
    const uid = req.auth.uid;
    const role = req.auth.token.traceRole as s.Role;
    if (!roles.includes(role)) fail('permission-denied', 'You do not have access to do this.');
    // Claims live in the ID token for up to an hour, so a removed or changed role is caught here.
    const staff = (await db.doc(`trace_staff/${uid}`).get()).data();
    if (!staff?.active || staff.role !== role) fail('permission-denied', 'Your access has changed. Please sign out and sign in again.');
    const parsed = schema.safeParse(req.data ?? {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      fail('invalid-argument', issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message);
    }
    return handler({ uid, role, name: staff.name, data: parsed.data });
  });
}

/** Loads a route the caller may enter data for on the given date, or throws. */
async function writableRoute(routeId: string, uid: string, role: s.Role, date: string) {
  const snap = await db.doc(`trace_routes/${routeId}`).get();
  if (!snap.exists) fail('not-found', 'This route does not exist.');
  const route = { id: snap.id, ...snap.data() } as s.RouteDoc;
  if (role !== 'super_admin') {
    if (route.supervisorUid !== uid) fail('permission-denied', 'This route is not assigned to you.');
    if (!route.active) fail('failed-precondition', 'This route is no longer active.');
  }
  if (!s.isEditableDate(date, role)) {
    fail(
      'failed-precondition',
      role === 'super_admin' ? 'Entries cannot be made for future dates.' : 'This date is outside the editing window. Ask a super admin to change it.',
    );
  }
  return route;
}

const ADMIN: s.Role[] = ['super_admin'];
const ENTRY: s.Role[] = ['super_admin', 'supervisor'];

export const traceSetStaff = call(ADMIN, s.setStaffInputSchema, async ({ uid, data }) => {
  let user = await auth.getUserByEmail(data.email).catch(() => null);
  let accountCreated = false;
  if (!user) {
    if (!data.active) fail('not-found', 'No account uses this email.');
    // Only the sign-in account, shared with Geodha. Its Geodha profile is made by Geodha's own
    // onboarding when they first open that app. The client then emails them a set-password link.
    user = await auth.createUser({ email: data.email });
    accountCreated = true;
  }
  if (user.uid === uid && (!data.active || data.role !== 'super_admin')) {
    fail('failed-precondition', 'You cannot remove your own super admin access.');
  }
  // Geodha may set other claims, so merge rather than replace.
  const claims = { ...user.customClaims };
  if (data.active) claims.traceRole = data.role;
  else delete claims.traceRole;
  await auth.setCustomUserClaims(user.uid, claims);

  const geodha = s.geodhaProfile((await geodhaDb.doc(`users/${user.uid}`).get()).data());
  const ref = db.doc(`trace_staff/${user.uid}`);
  const snap = await ref.get();
  const name = orNull(data.name) ?? snap.data()?.name ?? geodha?.displayName ?? geodha?.username ?? data.email.split('@')[0];
  await ref.set(
    { ...data, name, phone: orNull(data.phone), geodha, updatedAt: now(), updatedBy: uid, ...created(snap) },
    { merge: true },
  );
  return { uid: user.uid, accountCreated };
});

/** Keeps the Geodha profile copy on Trace staff records current. Reads Geodha's data, never writes it. */
export const traceSyncProfile = onDocumentWritten({ document: 'users/{uid}', database: '(default)', region: 'asia-south1' }, async (event) => {
  const after = s.geodhaProfile(event.data?.after.data());
  // Geodha writes users/{uid} for many reasons; skip unless a field Trace shows changed.
  if (JSON.stringify(s.geodhaProfile(event.data?.before.data())) === JSON.stringify(after)) return;
  const ref = db.doc(`trace_staff/${event.params.uid}`);
  if ((await ref.get()).exists) await ref.update({ geodha: after });
});

/**
 * Makes the traceRole claim match the person's staff record. Claims live on the account shared
 * with Geodha, so if Geodha code ever replaces them, Trace puts its role back at the next sign-in.
 */
export const traceRestoreRole = onCall({ region: 'asia-south1' }, async (req) => {
  if (!req.auth) fail('unauthenticated', 'Please sign in.');
  // The Complete tab's claim sits on the shared account too; put it back from the profile.
  const canComplete = await syncCompleteClaim(req.auth.uid, (await db.doc(`trace_profiles/${req.auth.uid}`).get()).data() as s.ProfileDoc | undefined);
  const staff = (await db.doc(`trace_staff/${req.auth.uid}`).get()).data();
  const role: s.Role | null = staff?.active ? staff.role : null;
  const user = await auth.getUser(req.auth.uid);
  if ((user.customClaims?.traceRole ?? null) !== role) {
    const claims = { ...user.customClaims };
    if (role) claims.traceRole = role;
    else delete claims.traceRole;
    await auth.setCustomUserClaims(user.uid, claims);
  }
  return { role, canComplete };
});

export const traceUpsertVehicle = call(ADMIN, s.upsertVehicleInputSchema, async ({ uid, data }) => {
  const number = s.normalizeVehicleNumber(data.number);
  const id = s.vehicleIdFromNumber(number) || fail('invalid-argument', 'Enter a valid vehicle number.');
  const ref = db.doc(`trace_vehicles/${id}`);
  await ref.set(
    {
      number,
      driverName: orNull(data.driverName),
      driverPhone: orNull(data.driverPhone),
      active: data.active,
      updatedAt: now(),
      updatedBy: uid,
      ...created(await ref.get()),
    },
    { merge: true },
  );
  return { id };
});

export const traceUpsertRoute = call(ADMIN, s.upsertRouteInputSchema, async ({ uid, data }) => {
  const ref = data.id ? db.doc(`trace_routes/${data.id}`) : db.collection('trace_routes').doc();
  const existing = await ref.get();
  if (data.id && !existing.exists) fail('not-found', 'This route does not exist.');

  let supervisorName: string | null = null;
  if (data.supervisorUid) {
    const staff = (await db.doc(`trace_staff/${data.supervisorUid}`).get()).data();
    if (!staff?.active || !ENTRY.includes(staff.role)) fail('invalid-argument', 'The chosen supervisor is not an active supervisor.');
    supervisorName = staff.name;
  }
  const vehicleIds = [...new Set(data.vehicleIds)];
  if (vehicleIds.length) {
    const snaps = await db.getAll(...vehicleIds.map((v) => db.doc(`trace_vehicles/${v}`)));
    if (snaps.some((v) => !v.exists)) fail('invalid-argument', 'One of the chosen vehicles does not exist.');
  }

  await ref.set({
    name: data.name,
    zone: orNull(data.zone),
    wardNumber: orNull(data.wardNumber),
    wardName: orNull(data.wardName),
    supervisorUid: data.supervisorUid ?? null,
    supervisorName,
    vehicleIds,
    linkWorkers: [...new Set(data.linkWorkers.map((n) => n.trim()).filter(Boolean))],
    generators: data.generators,
    active: data.active,
    updatedAt: now(),
    updatedBy: uid,
    createdAt: existing.get('createdAt') ?? now(),
  });
  return { id: ref.id };
});

export const traceSetGeneratorTypes = call(ADMIN, s.setGeneratorTypesInputSchema, async ({ uid, data }) => {
  const types = [...new Set(data.types.map((t) => t.trim()).filter(Boolean))];
  await db.doc('trace_config/generator_types').set({ types, updatedAt: now(), updatedBy: uid });
  return { types };
});

export const traceSaveDailyEntry = call(ENTRY, s.saveDailyEntryInputSchema, async ({ uid, role, name, data }) => {
  const route = await writableRoute(data.routeId, uid, role, data.date);
  const ref = db.doc(`trace_daily_entries/${route.id}_${data.date}`);
  const existing = await ref.get();
  await ref.set(
    {
      ...data,
      routeName: route.name,
      comment: orNull(data.comment),
      supervisorUid: route.supervisorUid,
      updatedBy: uid,
      updatedByName: name,
      updatedAt: now(),
      ...(existing.exists ? {} : { createdAt: now(), createdBy: uid }),
    },
    { merge: true },
  );
  return { id: ref.id };
});

export const traceAddBlackspot = call(ENTRY, s.addBlackspotInputSchema, async ({ uid, role, name, data }) => {
  const route = await writableRoute(data.routeId, uid, role, data.date);
  if (!data.photoPath.startsWith(`blackspots/${uid}/${data.date}/`) || data.photoPath.includes('..')) {
    fail('invalid-argument', 'The photo was not uploaded to your folder for this date.');
  }
  const [exists] = await bucket().file(data.photoPath).exists();
  if (!exists) fail('failed-precondition', 'The photo upload did not finish. Please try again.');

  const { lat, lng, accuracyM, ...rest } = data;
  const ref = await db.collection('trace_blackspots').add({
    ...rest,
    routeName: route.name,
    location: { lat, lng, accuracyM: accuracyM ?? null },
    approxQtyKg: data.approxQtyKg ?? null,
    comment: orNull(data.comment),
    supervisorUid: route.supervisorUid,
    enteredBy: uid,
    enteredByName: name,
    createdAt: now(),
  });
  return { id: ref.id };
});

export const traceDeleteBlackspot = call(ENTRY, s.deleteBlackspotInputSchema, async ({ uid, role, data }) => {
  const ref = db.doc(`trace_blackspots/${data.id}`);
  const spot = (await ref.get()).data() as s.BlackspotDoc | undefined;
  if (!spot) return { deleted: false };
  if (role !== 'super_admin') {
    if (spot.enteredBy !== uid) fail('permission-denied', 'You can only delete blackspots you added.');
    if (!s.isEditableDate(spot.date, role)) fail('failed-precondition', 'This date is outside the editing window.');
  }
  await ref.delete();
  await bucket().file(spot.photoPath).delete({ ignoreNotFound: true });
  return { deleted: true };
});

export const traceSaveHousehold = call(ENTRY, s.saveHouseholdInputSchema, async ({ uid, role, name, data }) => {
  const today = s.istDateString();
  const route = await writableRoute(data.routeId, uid, role, today);
  const linkWorkerName = data.linkWorkerName.trim();
  if (route.linkWorkers.length && !route.linkWorkers.includes(linkWorkerName)) {
    fail('invalid-argument', 'Choose a link worker from this route’s list.');
  }
  const vehicle = await db.doc(`trace_vehicles/${data.vehicleId}`).get();
  if (!vehicle.exists) fail('invalid-argument', 'Choose a vehicle from the list.');

  const bbmpCode = orNull(data.bbmpCode)?.toUpperCase().replace(/\s+/g, ' ') ?? null;
  const ref = bbmpCode ? db.doc(`trace_households/${s.householdIdFromBbmpCode(bbmpCode)}`) : db.collection('trace_households').doc();
  const location = { lat: data.lat, lng: data.lng, accuracyM: data.accuracyM ?? null };
  const team = { status: data.status, linkWorkerName, vehicleId: vehicle.id, routeId: route.id };

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const prev = snap.data() as s.HouseholdDoc | undefined;
    const visitCount = (prev?.visitCount ?? 0) + 1;
    // On a revisit, a blank field (e.g. nobody home) keeps what an earlier visit recorded.
    const keep = (key: 'ownerName' | 'ownerMobile' | 'citizenName' | 'citizenMobile') => orNull(data[key]) ?? prev?.[key] ?? null;

    tx.set(ref, {
      ...team,
      bbmpCode,
      vehicleNumber: vehicle.get('number'),
      ownerName: keep('ownerName'),
      ownerMobile: keep('ownerMobile'),
      citizenName: keep('citizenName'),
      citizenMobile: keep('citizenMobile'),
      address: data.address.trim(),
      location,
      routeName: route.name,
      date: today,
      firstVisitDate: prev?.firstVisitDate ?? today,
      visitCount,
      visitorUids: FieldValue.arrayUnion(uid),
      enteredBy: prev?.enteredBy ?? uid,
      enteredByName: prev?.enteredByName ?? name,
      lastVisitedBy: uid,
      lastVisitedByName: name,
      updatedAt: now(),
      createdAt: snap.get('createdAt') ?? now(),
    });
    tx.set(ref.collection('visits').doc(), { ...team, date: today, by: uid, byName: name, location, at: now() });
    return { id: ref.id, isRevisit: !!prev, visitCount };
  });
});

// ---------- Field reporting (pilot) ----------
// Anyone signed in may set up a profile and submit reports. Seeing the data needs a Trace role:
// people who choose "Admin" in their profile ask for it, and a super admin approves them.
// Completing shared survey entries needs approval too: people who choose "Supervisor" ask for it.
// It is the traceComplete claim, not traceRole, since traceRole 'supervisor' means a route
// supervisor for daily entries and households.

/** Refuses anyone but a super admin, checking the live staff record as call() does. */
async function requireSuperAdmin(uid: string, role: string | null) {
  const staff = role === 'super_admin' ? (await db.doc(`trace_staff/${uid}`).get()).data() : undefined;
  if (!staff?.active || staff.role !== 'super_admin') fail('permission-denied', 'This form is not available to you yet.');
}

/**
 * Sets or clears the traceComplete claim to match the profile, keeping the account's other claims
 * (Geodha's and traceRole). Returns whether the person may complete survey entries.
 */
async function syncCompleteClaim(uid: string, profile: s.ProfileDoc | undefined) {
  const want = s.profileCanComplete(profile);
  const user = await auth.getUser(uid);
  if ((user.customClaims?.[s.COMPLETE_CLAIM] === true) !== want) {
    const claims = { ...user.customClaims };
    if (want) claims[s.COMPLETE_CLAIM] = true;
    else delete claims[s.COMPLETE_CLAIM];
    await auth.setCustomUserClaims(uid, claims);
  }
  return want;
}

/** A callable for any signed-in account, with or without a Trace role. */
function signedIn<S extends z.ZodTypeAny>(
  schema: S,
  handler: (ctx: { uid: string; email: string | null; role: string | null; data: z.infer<S> }) => Promise<unknown>,
) {
  return onCall({ region: 'asia-south1' }, async (req) => {
    if (!req.auth) fail('unauthenticated', 'Please sign in.');
    const parsed = schema.safeParse(req.data ?? {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      fail('invalid-argument', issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message);
    }
    return handler({
      uid: req.auth.uid,
      email: (req.auth.token.email as string | undefined) ?? null,
      role: (req.auth.token.traceRole as string | undefined) ?? null,
      data: parsed.data,
    });
  });
}

export const traceSaveProfile = signedIn(s.saveProfileInputSchema, async ({ uid, email, data }) => {
  const ref = db.doc(`trace_profiles/${uid}`);
  const snap = await ref.get();
  const prev = snap.data() as s.ProfileDoc | undefined;
  // Choosing Admin asks for data access, and Supervisor for the Complete tab; an earlier decision
  // stands until a super admin changes it.
  const status = (asked: boolean, before?: s.AdminStatus | null): s.AdminStatus | null =>
    asked ? (before ?? 'pending') : before === 'approved' ? 'approved' : null;
  const adminStatus = status(data.role === 'admin', prev?.adminStatus);
  const supervisorStatus = status(data.role === 'supervisor', prev?.supervisorStatus);
  await ref.set({ ...data, email, adminStatus, supervisorStatus, updatedAt: now(), ...created(snap) }, { merge: true });
  return { adminStatus, supervisorStatus };
});

/** Approves or declines a request: admin (viewer role and the Complete tab) or supervisor (the Complete tab). */
export const traceDecideAdmin = call(ADMIN, s.decideAdminInputSchema, async ({ uid, data }) => {
  const ref = db.doc(`trace_profiles/${data.uid}`);
  const profile = (await ref.get()).data() as s.ProfileDoc | undefined;
  if (!profile) fail('not-found', 'This person has not set up a profile.');
  const decision: s.AdminStatus = data.approve ? 'approved' : 'rejected';
  if (data.access === 'supervisor') {
    await ref.update({ supervisorStatus: decision, supervisorDecidedBy: uid, supervisorDecidedAt: now() });
    await syncCompleteClaim(data.uid, { ...profile, supervisorStatus: decision });
    return { supervisorStatus: decision };
  }
  const user = await auth.getUser(data.uid);
  const staffRef = db.doc(`trace_staff/${data.uid}`);
  const staff = (await staffRef.get()).data();
  // Never downgrade someone who already has a stronger Trace role.
  const keepsOwnRole = staff?.active && ['super_admin', 'supervisor'].includes(staff.role);
  if (data.uid === uid && !data.approve) fail('failed-precondition', 'You cannot remove your own access.');
  if (!keepsOwnRole) {
    const claims = { ...user.customClaims };
    if (data.approve) claims.traceRole = 'viewer';
    else delete claims.traceRole;
    await auth.setCustomUserClaims(user.uid, claims);
    await staffRef.set(
      {
        email: user.email ?? profile.email,
        name: profile.name,
        phone: staff?.phone ?? null,
        role: 'viewer',
        active: data.approve,
        geodha: s.geodhaProfile((await geodhaDb.doc(`users/${user.uid}`).get()).data()),
        updatedAt: now(),
        updatedBy: uid,
        ...(staff ? {} : { createdAt: now() }),
      },
      { merge: true },
    );
  }
  await ref.update({ adminStatus: decision, decidedBy: uid, decidedAt: now() });
  await syncCompleteClaim(data.uid, { ...profile, adminStatus: decision });
  return { adminStatus: decision };
});

/**
 * A callable for people who may complete shared survey entries: super admins, and approved
 * supervisors and admins. Like call(), it checks the live record (staff or profile), not only the
 * token claim, so removed access is refused at once.
 */
function completer<S extends z.ZodTypeAny>(schema: S, handler: (ctx: { uid: string; name: string; data: z.infer<S> }) => Promise<unknown>) {
  return onCall({ region: 'asia-south1' }, async (req) => {
    if (!req.auth) fail('unauthenticated', 'Please sign in.');
    const uid = req.auth.uid;
    const [staffSnap, profileSnap] = await Promise.all([db.doc(`trace_staff/${uid}`).get(), db.doc(`trace_profiles/${uid}`).get()]);
    const staff = staffSnap.data();
    const profile = profileSnap.data() as s.ProfileDoc | undefined;
    const superAdmin = req.auth.token.traceRole === 'super_admin' && staff?.active && staff.role === 'super_admin';
    if (!superAdmin) {
      if (!profile) fail('failed-precondition', 'Set up your profile before updating reports.');
      if (!s.profileCanComplete(profile)) fail('permission-denied', 'Completing survey entries needs approval from a super admin.');
      if (req.auth.token[s.COMPLETE_CLAIM] !== true) fail('permission-denied', 'Your access has changed. Please sign out and sign in again.');
    }
    const parsed = schema.safeParse(req.data ?? {});
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      fail('invalid-argument', issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message);
    }
    return handler({ uid, name: profile?.name ?? staff!.name, data: parsed.data });
  });
}

/**
 * Checks the photos in cleaned answers: each must be uploaded into the caller's folder for this
 * draft, or already be on the report being updated. Returns them, reduced to the stored fields.
 */
async function checkPhotos(form: forms.FormDef, clean: forms.Answers, uid: string, clientId: string, previous: forms.Answers = {}) {
  const photos: forms.PhotoAnswer[] = [];
  for (const field of form.fields) {
    if (field.type !== 'photo' || !clean[field.id]) continue;
    const before = ((previous[field.id] as forms.PhotoAnswer[] | undefined) ?? []).map((p) => p.path ?? p.url);
    const list = (clean[field.id] as forms.PhotoAnswer[]).map((p) => {
      const kept = before.includes(p.path ?? p.url);
      if (!kept && (!p.path || !p.path.startsWith(`reports/${uid}/${clientId}/`) || p.path.includes('..'))) {
        fail('invalid-argument', 'A photo was not uploaded from this device.');
      }
      const out: forms.PhotoAnswer = { lat: p.lat, lng: p.lng, accuracyM: Number.isFinite(p.accuracyM) ? p.accuracyM : null, capturedAt: Number(p.capturedAt) || 0 };
      if (p.path) out.path = p.path;
      if (p.url && kept) out.url = p.url;
      return { out, isNew: !kept };
    });
    const fresh = list.filter((p) => p.isNew);
    const found = await Promise.all(fresh.map((p) => bucket().file(p.out.path!).exists()));
    if (found.some(([ok]) => !ok)) fail('failed-precondition', 'A photo upload did not finish. Please try again.');
    clean[field.id] = list.map((p) => p.out);
    photos.push(...list.map((p) => p.out));
  }
  return photos;
}

/** Where a report sits on the map: its location answer, else its first photo. */
const reportLocation = (clean: forms.Answers, photos: forms.PhotoAnswer[]) => {
  const at = (Object.values(clean).find((v) => v && typeof v === 'object' && !Array.isArray(v) && 'lat' in (v as object)) as forms.GeoFix | undefined) ?? photos[0];
  return at ? { lat: at.lat, lng: at.lng, accuracyM: at.accuracyM ?? null } : null;
};

/** Text for the report's name in lists, e.g. the shop name. */
const reportTitle = (form: forms.FormDef, clean: forms.Answers) =>
  (form.titleField && typeof clean[form.titleField] === 'string' ? (clean[form.titleField] as string) : null) || null;

export const traceSubmitReport = signedIn(s.submitReportInputSchema, async ({ uid, email, role, data }) => {
  const profile = (await db.doc(`trace_profiles/${uid}`).get()).data() as s.ProfileDoc | undefined;
  if (!profile) fail('failed-precondition', 'Set up your profile before submitting reports.');
  const form = forms.formById(data.formId) ?? fail('invalid-argument', 'This form no longer exists. Refresh the app.');
  if (form.superAdminOnly) await requireSuperAdmin(uid, role);
  const { errors, clean } = forms.validateAnswers(form, forms.upgradeAnswers(form.id, data.answers));
  const first = form.fields.find((f) => errors[f.id]);
  if (first) fail('invalid-argument', `${first.label}: ${errors[first.id]}`);
  const photos = await checkPhotos(form, clean, uid, data.clientId);

  const ref = db.doc(`trace_reports/${uid}_${data.clientId}`);
  const report = {
      formId: form.id,
      formVersion: form.version,
      formTitle: form.title,
      title: reportTitle(form, clean),
      ward: data.ward,
      organization: profile.organization,
      profileRole: profile.role,
      answers: clean,
      missing: [],
      photoPaths: photos.flatMap((p) => (p.path ? [p.path] : [])),
      location: reportLocation(clean, photos),
      date: s.istDateString(),
      startedAt: data.startedAt,
      submittedBy: uid,
      submittedByName: profile.name,
      submittedByEmail: email,
      submittedAt: now(),
  };
  // A Mixed Waste Report on a house also adds to that house's counts; a quick report has no house.
  if (form.id === 'waste-violation' && clean.house) return submitViolation(ref, report, clean, uid);
  try {
    await ref.create(report);
  } catch (e) {
    // Already saved by an earlier attempt whose reply was lost: report success again.
    if ((e as { code?: number }).code !== 6) throw e;
  }
  return { id: ref.id };
});

// ---------- House registry (Mixed Waste Report) ----------

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const fixOf = (v: unknown) => (v && typeof v === 'object' && 'lat' in v ? { lat: (v as forms.GeoFix).lat, lng: (v as forms.GeoFix).lng, accuracyM: (v as forms.GeoFix).accuracyM ?? null } : null);

/** House details taken from answers: the report's "New house" fields, or a building survey's. */
function houseDetails(answers: forms.Answers) {
  const details = {
    buildingType: str(answers.buildingType),
    families: typeof answers.families === 'number' ? answers.families : null,
    bbmpCode: str(answers.bbmpCode),
    address: str(answers.address),
    ownerName: str(answers.ownerName),
    ownerMobile: str(answers.ownerMobile),
    citizenName: str(answers.citizenName),
    citizenMobile: str(answers.citizenMobile),
  };
  return { ...details, label: s.houseLabel(details) };
}

/**
 * Houses registered near a point in a ward, closest first, for the house picker. Building surveys
 * not yet tracked are offered as `bo_<report id>`. Returns no phone numbers.
 */
export const traceNearbyHouses = signedIn(s.nearbyHousesInputSchema, async ({ uid, role, data }) => {
  if (!(await db.doc(`trace_profiles/${uid}`).get()).exists) fail('failed-precondition', 'Set up your profile first.');
  // Only the Mixed Waste Report uses houses, and only super admins may use it for now.
  if (forms.formById('waste-violation')?.superAdminOnly) await requireSuperAdmin(uid, role);
  const [houses, surveys] = await Promise.all([
    db.collection('trace_houses').where('ward', '==', data.ward).get(),
    db.collection('trace_reports').where('formId', '==', 'building-owner').where('ward', '==', data.ward).get(),
  ]);
  const here = { lat: data.lat, lng: data.lng, accuracyM: null };
  const out: s.HouseSummary[] = [];
  const add = (id: string, h: Partial<s.HouseDoc>) => {
    if (!h.location) return;
    const m = Math.round(forms.distanceM(here, h.location));
    if (m > forms.HOUSE_NEAR_M) return;
    out.push({
      id,
      label: h.label ?? s.houseLabel(h),
      m,
      buildingType: h.buildingType ?? null,
      families: h.families ?? null,
      address: h.address ?? null,
      visits: h.visits ?? 0,
      mixedCount: h.mixedCount ?? 0,
      awarenessCount: h.awarenessCount ?? 0,
      penaltyCount: h.penaltyCount ?? 0,
      lastVisit: h.lastVisit ? { date: h.lastVisit.date, waste: h.lastVisit.waste } : null,
    });
  };
  const tracked = new Set(houses.docs.map((d) => d.id));
  houses.docs.forEach((d) => add(d.id, d.data() as s.HouseDoc));
  surveys.docs.forEach((d) => {
    if (tracked.has(`bo_${d.id}`)) return;
    const r = d.data() as s.ReportDoc;
    add(`bo_${d.id}`, { ...houseDetails(r.answers), location: r.location });
  });
  return { houses: out.sort((a, b) => a.m - b.m).slice(0, 8) };
});

/**
 * Saves a Mixed Waste Report and adds it to its house's counts, registering the house first when
 * it is new or comes from a building survey. One transaction, so a retried draft counts once.
 */
async function submitViolation(ref: FirebaseFirestore.DocumentReference, report: Record<string, unknown>, clean: forms.Answers, uid: string) {
  const pick = clean.house as forms.HouseAnswer;
  const isNew = pick.id === forms.NEW_HOUSE;
  const houseRef = db.doc(`trace_houses/${isNew ? ref.id : pick.id}`);
  const surveyRef = pick.id.startsWith('bo_') ? db.doc(`trace_reports/${pick.id.slice(3)}`) : null;
  const mixed = clean.waste === forms.MIXED;
  const penalty = clean.penalty === 'Yes';

  await db.runTransaction(async (tx) => {
    const [saved, house, survey] = await Promise.all([tx.get(ref), tx.get(houseRef), surveyRef ? tx.get(surveyRef) : null]);
    // Already saved by an earlier attempt whose reply was lost.
    if (saved.exists) return;
    let label: string;
    if (house.exists) label = (house.data() as s.HouseDoc).label;
    else {
      const from = isNew ? { formId: 'waste-violation', answers: clean, location: report.location as s.GeoPoint | null } : (survey?.data() as s.ReportDoc | undefined);
      if (!from || (!isNew && from.formId !== 'building-owner')) fail('not-found', 'This house is no longer registered. Pick it again or add it as new.');
      const details = houseDetails(from.answers);
      label = details.label;
      tx.create(houseRef, {
        ...details,
        ward: report.ward,
        location: isNew ? report.location : (from.location ?? fixOf(from.answers.location)),
        source: isNew ? 'waste-violation' : 'building-owner',
        sourceReportId: isNew ? ref.id : surveyRef!.id,
        visits: 0,
        mixedCount: 0,
        segregatedCount: 0,
        awarenessCount: 0,
        penaltyCount: 0,
        penaltyTotal: 0,
        lastVisit: null,
        createdBy: uid,
        createdAt: now(),
      });
    }
    tx.set(
      houseRef,
      {
        visits: FieldValue.increment(1),
        mixedCount: FieldValue.increment(mixed ? 1 : 0),
        segregatedCount: FieldValue.increment(mixed ? 0 : 1),
        awarenessCount: FieldValue.increment(clean.awareness === 'Yes' ? 1 : 0),
        penaltyCount: FieldValue.increment(penalty ? 1 : 0),
        penaltyTotal: FieldValue.increment(penalty && typeof clean.penaltyAmount === 'number' ? clean.penaltyAmount : 0),
        lastVisit: { date: report.date, waste: clean.waste, reportId: ref.id, byName: report.submittedByName },
        updatedAt: now(),
      },
      { merge: true },
    );
    tx.create(ref, { ...report, title: label, houseId: houseRef.id, answers: { ...clean, house: { id: houseRef.id, label } } });
  });
  return { id: ref.id, houseId: houseRef.id };
}

/**
 * Completes or corrects a submitted report (forms marked `editable`). Questions may still be left
 * blank, since an owner may be away; they stay on the report's `missing` list. Every change is
 * kept in the report's `edits` history.
 */
export const traceUpdateReport = completer(s.updateReportInputSchema, async ({ uid, name, data }) => {
  const ref = db.doc(`trace_reports/${data.reportId}`);
  const report = (await ref.get()).data() as s.ReportDoc | undefined;
  if (!report) fail('not-found', 'This report no longer exists.');
  const form = forms.formById(report.formId) ?? fail('failed-precondition', 'This form no longer exists.');
  if (!form.editable) fail('permission-denied', 'Reports from this form cannot be changed.');

  const { errors, missing, clean } = forms.validateAnswers(form, forms.upgradeAnswers(form.id, data.answers));
  const invalid = form.fields.find((f) => errors[f.id] && !missing.includes(f.id));
  if (invalid) fail('invalid-argument', `${invalid.label}: ${errors[invalid.id]}`);
  const photos = await checkPhotos(form, clean, uid, data.clientId, report.answers);

  const changed: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of new Set([...Object.keys(report.answers), ...Object.keys(clean)])) {
    const [from, to] = [report.answers[key] ?? null, clean[key] ?? null];
    if (JSON.stringify(from) !== JSON.stringify(to)) changed[key] = { from, to };
  }
  if (!Object.keys(changed).length && data.ward === report.ward) return { id: ref.id, missing, changed: 0 };

  const batch = db.batch();
  batch.update(ref, {
    answers: clean,
    missing,
    ward: data.ward,
    formVersion: form.version,
    title: reportTitle(form, clean) ?? report.title ?? null,
    photoPaths: photos.flatMap((p) => (p.path ? [p.path] : [])),
    location: reportLocation(clean, photos) ?? report.location,
    updatedAt: now(),
    updatedBy: uid,
    updatedByName: name,
    editCount: FieldValue.increment(1),
  });
  batch.set(ref.collection('edits').doc(data.clientId), { by: uid, byName: name, at: now(), changed: JSON.parse(JSON.stringify(changed)) });
  await batch.commit();
  return { id: ref.id, missing, changed: Object.keys(changed).length };
});
