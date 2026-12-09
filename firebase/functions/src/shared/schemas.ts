import { z } from 'zod';

export const ROLES = ['super_admin', 'supervisor', 'viewer'] as const;
export type Role = (typeof ROLES)[number];
export const HOUSEHOLD_STATUSES = ['available', 'locked', 'vacant'] as const;
export type HouseholdStatus = (typeof HOUSEHOLD_STATUSES)[number];

/** 'super_admin' -> 'Super admin' */
export const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replace('_', ' ');

// Supervisors may add or change data for today and this many days before it (IST).
export const SUPERVISOR_EDIT_DAYS = 2;

export const DEFAULT_GENERATOR_TYPES = ['Households', 'Shops / Commercial', 'Hotels / Restaurants', 'Bulk generators', 'Institutions', 'Markets'];
export const DEFAULT_VEHICLE_NUMBERS = (
  'KA 03 AG 3182,KA 03 AG 3164,KA 51 AD 3697,KA 03 AG 3188,KA 01 AG 1060,KA 01 AF 6311,KA 01 AF 6436,KA 01 AG 1901,KA 53 C 9948,' +
  'KA 51 AA 4075,KA 01 AS 4272,KA 03 AG 3187,KA 51 AD 1294,KA 03 AG 3173,KA 03 AG 3176,KA 03 AG 3170,KA 51 AD 1309,KA 51 AN 1270,' +
  'KA 51 AD 2607,KA 01 AJ 4273,KA 03 AG 3174,KA 53 C 9951,KA 53 C 9947,KA 03 AG 3171,KA 51 AD 3702,KA 03 AG 3168,KA 03 AG 3172,' +
  'KA 51 AD 2606,KA 53 D 0224,KA 53 D 1025,KA 51 AD 2593'
).split(',');

export const normalizeVehicleNumber = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
export const vehicleIdFromNumber = (v: string) => normalizeVehicleNumber(v).replace(/ /g, '');
export const householdIdFromBbmpCode = (code: string) =>
  `bbmp_${code
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;

// ---------- Inputs (validated by the functions) ----------

const mobile = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number')
  .nullish()
  .or(z.literal(''));
const id = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[^/]+$/, 'Invalid id');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const kg = z.number().finite().min(0, 'Cannot be negative').max(1_000_000, 'Too large');
const text = (max: number) => z.string().trim().max(max).nullish();
const point = { lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracyM: z.number().min(0).max(100_000).nullish() };

export const setStaffInputSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  // Blank keeps the saved name, or uses their Geodha username.
  name: text(100),
  phone: mobile,
  role: z.enum(ROLES),
  active: z.boolean(),
});

export const upsertVehicleInputSchema = z.object({
  number: z.string().trim().min(4, 'Enter the vehicle number').max(20),
  driverName: text(100),
  driverPhone: mobile,
  active: z.boolean(),
});

export const upsertRouteInputSchema = z.object({
  id: id.nullish(),
  name: z.string().trim().min(1, 'Route name is required').max(100),
  zone: text(60),
  wardNumber: text(20),
  wardName: text(100),
  supervisorUid: id.nullish(),
  vehicleIds: z.array(id).max(50),
  linkWorkers: z.array(z.string().trim().min(1).max(100)).max(100),
  generators: z.record(z.string().trim().min(1).max(60), z.number().int().min(0).max(1_000_000)),
  active: z.boolean(),
});

export const setGeneratorTypesInputSchema = z.object({ types: z.array(z.string().trim().min(1).max(60)).min(1).max(50) });

export const saveDailyEntryInputSchema = z.object({ routeId: id, date, wetKg: kg, dryKg: kg, rejectKg: kg, comment: text(1000) });

export const addBlackspotInputSchema = z.object({
  routeId: id,
  date,
  photoPath: z.string().min(1).max(512),
  ...point,
  locationSource: z.enum(['device', 'exif']),
  capturedAt: z.number().int().positive(),
  approxQtyKg: kg.nullish(),
  comment: text(1000),
});

export const deleteBlackspotInputSchema = z.object({ id });

export const saveHouseholdInputSchema = z
  .object({
    routeId: id,
    bbmpCode: text(60),
    status: z.enum(HOUSEHOLD_STATUSES),
    linkWorkerName: z.string().trim().min(1, 'Choose the link worker').max(100),
    vehicleId: id,
    ownerName: text(100),
    ownerMobile: mobile,
    citizenName: text(100),
    citizenMobile: mobile,
    address: z.string().trim().min(3, 'Enter the site number and address').max(500),
    ...point,
  })
  .superRefine((v, ctx) => {
    if (v.status !== 'available') return;
    const required = { ownerName: 'Owner name', ownerMobile: 'Owner mobile', citizenName: 'Citizen name', citizenMobile: 'Citizen mobile' };
    for (const [key, name] of Object.entries(required)) {
      if (!v[key as keyof typeof required]) ctx.addIssue({ code: 'custom', path: [key], message: `${name} is required` });
    }
  });

// ---------- Stored documents (as read by the client) ----------

type Doc<T> = T & { id: string };
export interface GeoPoint {
  lat: number;
  lng: number;
  accuracyM: number | null;
}
/** What Trace shows from a person's Geodha profile (users/{uid} in the (default) database). */
export interface GeodhaProfile {
  username: string | null;
  displayName: string | null;
  avatar: string | null;
  city: string | null;
}
const str = (value: unknown) => (typeof value === 'string' && value.trim()) || null;
/** Picks the fields Trace shows from a Geodha users/{uid} document. Trace only reads that document. */
export function geodhaProfile(user: Record<string, any> | undefined): GeodhaProfile | null {
  if (!user) return null;
  return {
    username: str(user.username),
    displayName: str(user.displayName),
    avatar: str(user.profile?.avatar),
    city: str(user.profile?.city) ?? str(user.profile?.location?.city),
  };
}
export type StaffDoc = Doc<Omit<z.infer<typeof setStaffInputSchema>, 'name'> & { name: string; geodha?: GeodhaProfile | null }>;
export type VehicleDoc = Doc<z.infer<typeof upsertVehicleInputSchema>>;
export type RouteDoc = Doc<z.infer<typeof upsertRouteInputSchema> & { supervisorName: string | null }>;
export type DailyEntryDoc = Doc<z.infer<typeof saveDailyEntryInputSchema> & { routeName: string; updatedByName: string }>;
export type BlackspotDoc = Doc<
  Omit<z.infer<typeof addBlackspotInputSchema>, 'lat' | 'lng' | 'accuracyM'> & {
    routeName: string;
    location: GeoPoint;
    enteredBy: string;
    enteredByName: string;
  }
>;
export type HouseholdDoc = Doc<
  Omit<z.infer<typeof saveHouseholdInputSchema>, 'lat' | 'lng' | 'accuracyM'> & {
    location: GeoPoint;
    vehicleNumber: string;
    routeName: string;
    date: string;
    firstVisitDate: string;
    visitCount: number;
    enteredBy: string;
    enteredByName: string;
    lastVisitedByName: string;
  }
>;

// ---------- Dates (IST calendar days) ----------

export const istDateString = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(at);

export function addDays(date: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function isEditableDate(date: string, role: Role, today = istDateString()): boolean {
  if (date > today) return false;
  if (role === 'super_admin') return true;
  return role === 'supervisor' && date >= addDays(today, -SUPERVISOR_EDIT_DAYS);
}

// ---------- Field reporting (pilot): profiles, access requests and form submissions ----------

/** Pilot wards. The first five use the old 198-ward BBMP delimitation; Kasavanahalli uses the new GBA 369 one. */
export const WARDS = [
  { id: '174', number: '174', name: 'HSR Layout', delimitation: 'BBMP 198', label: 'HSR Layout | Ward 174' },
  { id: '175', number: '175', name: 'Bommanahalli', delimitation: 'BBMP 198', label: 'Bommanahalli | Ward 175' },
  { id: '189', number: '189', name: 'Hongasandra', delimitation: 'BBMP 198', label: 'Hongasandra | Ward 189' },
  { id: '190', number: '190', name: 'Mangammanapalya', delimitation: 'BBMP 198', label: 'Mangammanapalya | Ward 190' },
  { id: '191', number: '191', name: 'Singasandra', delimitation: 'BBMP 198', label: 'Singasandra | Ward 191' },
  { id: 'gba-131', number: '131', name: 'Kasavanahalli', delimitation: 'GBA 369', label: 'Kasavanahalli | BSCC Ward 131 (GBA)' },
] as const;
export type WardId = (typeof WARDS)[number]['id'];
export const WARD_IDS = WARDS.map((w) => w.id) as [WardId, ...WardId[]];
export const wardName = (id?: string | null) => {
  return WARDS.find((x) => x.id === id)?.label ?? id ?? '';
};

export const ORGANIZATIONS = ['Saahas', 'SRI ANNAPOORNESWARI ASSOCIATES'] as const;
export const PROFILE_ROLES = ['supervisor', 'link_worker', 'admin'] as const;
export const PROFILE_ROLE_LABELS: Record<(typeof PROFILE_ROLES)[number], string> = {
  supervisor: 'Supervisor',
  link_worker: 'Link worker / Community mobiliser',
  admin: 'Admin',
};
export type ProfileRole = (typeof PROFILE_ROLES)[number];
export type AdminStatus = 'pending' | 'approved' | 'rejected';

export const saveProfileInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  ward: z.enum(WARD_IDS, 'Choose your ward'),
  organization: z.enum(ORGANIZATIONS, 'Choose your organization'),
  role: z.enum(PROFILE_ROLES, 'Choose your role'),
});
export type ProfileDoc = Doc<
  z.infer<typeof saveProfileInputSchema> & {
    email: string | null;
    adminStatus: AdminStatus | null;
    /** Choosing Supervisor asks to complete shared survey entries (the Complete tab). */
    supervisorStatus?: AdminStatus | null;
  }
>;

/** Custom claim, merged with Geodha's and traceRole, for people approved to complete shared survey entries. */
export const COMPLETE_CLAIM = 'traceComplete';
/** Approved supervisors and approved admins may complete shared survey entries; super admins always may. */
export const profileCanComplete = (p?: Pick<ProfileDoc, 'adminStatus' | 'supervisorStatus'> | null) =>
  p?.supervisorStatus === 'approved' || p?.adminStatus === 'approved';

/** access: which request is decided; admin gives the viewer role, supervisor only the Complete tab. */
export const decideAdminInputSchema = z.object({ uid: id, approve: z.boolean(), access: z.enum(['admin', 'supervisor']).default('admin') });

export const submitReportInputSchema = z.object({
  formId: z.string().min(1).max(60),
  /** The draft's id, so a retry after a dropped connection does not save the report twice. */
  clientId: z.string().regex(/^[a-z0-9-]{8,64}$/, 'Invalid draft id'),
  ward: z.enum(WARD_IDS, 'Choose the ward'),
  startedAt: z.number().int().positive(),
  answers: z.record(z.string().max(60), z.unknown()),
});
export const updateReportInputSchema = z.object({
  reportId: id,
  clientId: z.string().regex(/^[a-z0-9-]{8,64}$/, 'Invalid draft id'),
  ward: z.enum(WARD_IDS, 'Choose the ward'),
  answers: z.record(z.string().max(60), z.unknown()),
});

export type ReportDoc = Doc<{
  formId: string;
  formVersion: number;
  formTitle: string;
  ward: WardId;
  organization: string;
  profileRole: ProfileRole;
  answers: Record<string, unknown>;
  photoPaths: string[];
  /** Name shown in lists, e.g. the shop name. */
  title?: string | null;
  /** Required questions still unanswered (reports imported from the Google Form, or updated in part). */
  missing?: string[];
  location: GeoPoint | null;
  /** Imported reports: where they came from, their original ID and how sure their location is. */
  source?: 'google-form';
  legacyId?: string;
  locationNote?: string | null;
  importNotes?: string | null;
  updatedAt?: { seconds: number } | null;
  updatedByName?: string;
  editCount?: number;
  date: string;
  startedAt: number;
  submittedBy: string;
  submittedByName: string;
  submittedByEmail: string | null;
  submittedAt: { seconds: number } | null;
}>;

// ---------- House registry: houses tracked by the Mixed Waste Report ----------

export const nearbyHousesInputSchema = z.object({
  ward: z.enum(WARD_IDS, 'Choose the ward'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** What the house picker shows for a house: no phone numbers, since any field user may look. */
export interface HouseSummary {
  id: string;
  label: string;
  /** Metres from the report's location. */
  m: number;
  buildingType: string | null;
  families: number | null;
  address: string | null;
  visits: number;
  mixedCount: number;
  awarenessCount: number;
  penaltyCount: number;
  lastVisit: { date: string; waste: string } | null;
}

/**
 * A house in `trace_houses`. Registered from a Mixed Waste Report's "New house" details, or from
 * a Survey of Building Owners the first time a report picks it (id `bo_<report id>`). Every report
 * on it adds to its counts.
 */
export type HouseDoc = Doc<{
  ward: WardId;
  location: GeoPoint | null;
  label: string;
  buildingType: string | null;
  families: number | null;
  bbmpCode: string | null;
  address: string | null;
  ownerName: string | null;
  ownerMobile: string | null;
  citizenName: string | null;
  citizenMobile: string | null;
  source: 'waste-violation' | 'building-owner';
  sourceReportId: string;
  visits: number;
  mixedCount: number;
  segregatedCount: number;
  awarenessCount: number;
  penaltyCount: number;
  penaltyTotal: number;
  lastVisit: { date: string; waste: string; reportId: string; byName: string } | null;
  createdBy: string;
}>;

/** A house's name in lists: owner, BBMP code or the start of the address. */
export function houseLabel(h: { ownerName?: unknown; bbmpCode?: unknown; address?: unknown }) {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const address = str(h.address);
  const parts = [str(h.ownerName), str(h.bbmpCode), address && (address.length > 60 ? `${address.slice(0, 57)}…` : address)].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'House (no details)';
}
