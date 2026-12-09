import { DEFAULT_VEHICLE_NUMBERS } from './schemas';

// Field reporting forms. Each form is data: the app renders it, saves drafts of it, and the
// traceSubmitReport function validates submissions against the same definition.
// To change a form, edit it here and bump its `version`; old submissions keep the version they used.

export interface GeoFix {
  lat: number;
  lng: number;
  accuracyM: number | null;
}
/** Where a location answer came from: a live photo's stamp, the phone's GPS, or a pin on the map. */
export const LOCATION_SOURCES = ['photo', 'device', 'map'] as const;
export type LocationAnswer = GeoFix & { source?: (typeof LOCATION_SOURCES)[number] };

/**
 * A photo taken live in the app, stamped with where and when it was taken (`path` in the trace
 * bucket), or a photo imported from the earlier Google Form (`url`, a Google Drive link).
 */
export interface PhotoAnswer extends GeoFix {
  path?: string;
  url?: string;
  capturedAt: number;
}

interface Base {
  id: string;
  label: string;
  help?: string;
  required?: boolean;
  /** Show this field only when another field's answer is (one of) the given value(s). */
  showIf?: { field: string; is: string | string[] };
  /** Required only when another field's answer is (one of) the given value(s). */
  requiredIf?: { field: string; is: string | string[] };
  /** Required unless another field's answer is (one of) the given value(s). */
  requiredUnless?: { field: string; is: string | string[] };
}
export type Field =
  /** geocodeFrom: fill a blank answer with the street address of that location field. */
  | (Base & { type: 'text' | 'textarea' | 'phone' | 'date' | 'time'; placeholder?: string; geocodeFrom?: string })
  | (Base & { type: 'number'; min?: number; max?: number; unit?: string })
  | (Base & { type: 'choice' | 'select'; options: string[]; other?: boolean })
  | (Base & { type: 'multi'; options: string[]; other?: boolean })
  | (Base & { type: 'photo'; min?: number; max?: number })
  /**
   * fromPhoto: take the location from the first photo of that field when there is none yet.
   * map: also allow placing a pin on a map (for a poor GPS fix, or a spot seen from across the road).
   */
  | (Base & { type: 'location'; fromPhoto?: string; map?: boolean })
  /** A street picked from the ward's list (STREETS), or typed when the ward has none or it is missing. */
  | (Base & { type: 'street' })
  /**
   * A house from the registry, found near the report's location (`near` names the location field),
   * or NEW_HOUSE to register one with the fields shown for it. The answer is a HouseAnswer.
   */
  | (Base & { type: 'house'; near: string })
  | { type: 'section'; id: string; label: string; help?: string; showIf?: Base['showIf'] };

export interface FormDef {
  id: string;
  /** The shareable address of the form: /f/{slug}. Keep it short and never change it once shared. */
  slug: string;
  version: number;
  title: string;
  description: string;
  fields: Field[];
  /** Submitted reports can be completed and corrected later by any field user. */
  editable?: boolean;
  /** The field holding the name shown in lists of reports. */
  titleField?: string;
  /** Only super admins see and submit it, e.g. while it is being tried out before roll-out. */
  superAdminOnly?: boolean;
}

export type Answers = Record<string, unknown>;

/** The answer to a `house` field: a registered house's id (and its name, for display), or NEW_HOUSE. */
export interface HouseAnswer {
  id: string;
  label?: string;
}
export const NEW_HOUSE = 'new';
/** Houses this close to the report's location are offered to pick from. */
export const HOUSE_NEAR_M = 50;


/** Streets per ward, in the order they are walked. Wards without a list get a text box. */
export const STREETS: Record<string, string[]> = {
  'gba-131': [
    'Harlur Main Road',
    'Ambalipura',
    'Sarjapur Road',
    'Birla Circle / PNR Mall',
    'Norbert Church Road',
    'Bata Showroom Road',
    'Green Villas Layout',
    'Ayyappa Temple area',
    'Classic Layout (SBI Bank Road)',
    'Buvi Colony',
    'Dinne Anjaneya Swamy Temple Road',
    'Kasavanahalli Main Road',
  ],
};
export const OTHER_STREET = 'Other street';

/** Private vendors already known; anyone else is added with "Other". */
export const KNOWN_VENDORS = ['Ambrish', 'Naveen', 'Viji'];
export const DONT_KNOW = "Don't know";
export const RESIDENTIAL = 'Apartment / PG / residential';
/** "Not available": the surveyor could not get this answer. */
export const NA = 'N.A.';
export const GBA = 'GBA';
export const PRIVATE = 'Private vendor';
/** One dry waste option since version 4, which merged "Dry" and "Recyclable (...)". */
export const DRY_WASTE = 'Dry waste (paper, plastic, cardboard, metal, glass, etc)';
const OLD_DRY = ['Dry', 'Recyclable (paper, plastic, cardboard, metal, glass)'];
const COLLECTED = [GBA, PRIVATE];
/** Other ways waste is handled, asked as an optional extra since version 3. */
const OTHER_DISPOSAL = ['Kabadiwala / waste picker', 'Composting on site', 'Mixed with residential bins', 'Burning', 'Dumping on road / vacant plot'];
export const MIXED = 'Mixed waste';
export const SEGREGATED = 'Segregated';
const NEW = { field: 'house', is: NEW_HOUSE };

export const FORMS: FormDef[] = [
  {
    id: 'commercial-generator',
    slug: 'commercial',
    version: 4,
    title: 'Commercial Waste Generator Survey',
    description: 'One response per shop, establishment or apartment.',
    editable: true,
    titleField: 'shopName',
    fields: [
      {
        id: 'shopPhoto',
        type: 'photo',
        label: 'Photo of the shop front',
        help: 'Show the shop front and signboard clearly. Location and time are stamped on it.',
        required: true,
        min: 1,
        max: 2,
      },
      { id: 'location', type: 'location', label: 'Location', help: 'Taken from your phone. Stand at the entrance.', required: true },
      { id: 'street', type: 'street', label: 'Street', required: true },
      { id: 'landmark', type: 'text', label: 'Nearest landmark', placeholder: 'Opp. Aradhana Hotel' },
      { id: 'kind', type: 'choice', label: 'What is it?', required: true, options: ['Shop / commercial', RESIDENTIAL] },
      { id: 'shopName', type: 'text', label: 'Name on the signboard', requiredUnless: { field: 'noSignboard', is: 'No signboard' } },
      { id: 'noSignboard', type: 'multi', label: 'No name?', options: ['No signboard'] },
      {
        id: 'businessType',
        type: 'select',
        label: 'Type of business',
        required: true,
        showIf: { field: 'kind', is: 'Shop / commercial' },
        options: [
          'Grocery / Kirana',
          'Restaurant / Hotel',
          'Bakery / Sweet shop',
          'Meat / Fish shop',
          'Fruit and vegetable vendor',
          'Bar',
          'Salon / Beauty parlour',
          'Clinic / Hospital',
          'Medical store / Pharmacy',
          'Office',
          'Clothing / Textiles',
          'Mobile shop',
          'Stationery shop',
          'Garage / Bike service',
          'Laundry',
          'Liquor store',
          'Hardware / Electricals',
        ],
        other: true,
      },
      { id: 'units', type: 'number', label: 'Number of flats / rooms', required: true, min: 1, max: 5000, showIf: { field: 'kind', is: RESIDENTIAL } },
      { id: 'occupancy', type: 'choice', label: 'How full is it?', options: ['Mostly occupied', 'About half', 'Mostly vacant', DONT_KNOW], showIf: { field: 'kind', is: RESIDENTIAL } },
      { id: 'composting', type: 'choice', label: 'Do they compost on site?', required: true, options: ['Yes', 'No', DONT_KNOW], showIf: { field: 'kind', is: RESIDENTIAL } },
      {
        id: 'wasteTypes',
        type: 'multi',
        label: 'Types of waste generated',
        required: true,
        options: ['Wet / organic', DRY_WASTE, 'Sanitary', 'Hazardous / biomedical', 'E-waste'],
        other: true,
      },
      {
        id: 'quantityPerDay',
        type: 'choice',
        label: 'Waste per day (approx.)',
        help: 'If they do not know kg: a full 10-litre bucket is about 5 kg, a big black bag about 10 kg.',
        required: true,
        options: ['Less than 2 kg', '2 to 5 kg', '5 to 10 kg', '10 to 25 kg', '25 to 50 kg', '50 to 100 kg', 'More than 100 kg', DONT_KNOW],
      },
      { id: 'collectorType', type: 'choice', label: 'Who collects the waste?', required: true, options: [GBA, PRIVATE, NA] },
      {
        id: 'vendorName',
        type: 'select',
        label: 'Collector / vendor name',
        help: 'For GBA, the auto driver or supervisor. N.A. if they cannot tell you.',
        required: true,
        options: [...KNOWN_VENDORS, NA],
        other: true,
        showIf: { field: 'collectorType', is: COLLECTED },
      },
      { id: 'vendorPhone', type: 'phone', label: 'Collector / vendor phone', requiredUnless: { field: 'vendorPhoneNA', is: NA }, showIf: { field: 'collectorType', is: COLLECTED } },
      { id: 'vendorPhoneNA', type: 'multi', label: 'No phone number?', options: [NA], showIf: { field: 'collectorType', is: COLLECTED } },
      { id: 'otherDisposal', type: 'multi', label: 'Is any waste also handled another way?', help: 'Optional. Tick all that apply.', options: OTHER_DISPOSAL, other: true },
      {
        id: 'collectionFrequency',
        type: 'choice',
        label: 'How often is it collected?',
        required: true,
        options: ['Daily', 'Alternate days', 'Twice a week', 'Weekly', 'Irregular', 'Not collected', DONT_KNOW],
      },
      { id: 'segregation', type: 'choice', label: 'Is the waste segregated?', required: true, options: ['Fully segregated', 'Partially segregated', 'Mixed waste', DONT_KNOW] },
      {
        id: 'biomedicalCollector',
        type: 'text',
        label: 'Who collects sanitary / biomedical waste?',
        placeholder: 'Authorised collector name, or none',
        showIf: { field: 'wasteTypes', is: ['Sanitary', 'Hazardous / biomedical'] },
      },
      { id: 'ownerName', type: 'text', label: 'Owner / manager name', requiredUnless: { field: 'ownerContactNA', is: NA } },
      { id: 'ownerPhone', type: 'phone', label: 'Owner / manager phone', help: 'Ask for their consent first.', requiredUnless: { field: 'ownerContactNA', is: NA } },
      { id: 'ownerContactNA', type: 'multi', label: 'Owner not available or declined?', options: [NA] },
      { id: 'remarks', type: 'textarea', label: 'Remarks' },
    ],
  },
  {
    id: 'building-owner',
    slug: 'building',
    version: 1,
    title: 'Survey of Building Owners',
    description: 'Door-to-door survey of buildings, their owners and residents.',
    fields: [
      { id: 'photo', type: 'photo', label: 'Photo of the building (optional)', max: 1 },
      { id: 'location', type: 'location', label: 'Location of the building', help: 'Captured from your phone when the form opens. Stand at the building.', required: true },
      { id: 'bbmpCode', type: 'text', label: 'BBMP code with marking number' },
      { id: 'status', type: 'choice', label: 'Household status', required: true, options: ['Available', 'Locked', 'Vacant'] },
      { id: 'linkWorker', type: 'text', label: 'Link worker / community mobiliser name', required: true },
      { id: 'autoNumber', type: 'select', label: 'Auto number', required: true, options: DEFAULT_VEHICLE_NUMBERS },
      { id: 'ownerName', type: 'text', label: 'Building owner name', requiredIf: { field: 'status', is: 'Available' } },
      { id: 'ownerMobile', type: 'phone', label: 'Building owner mobile number', requiredIf: { field: 'status', is: 'Available' } },
      { id: 'citizenName', type: 'text', label: 'Citizen name', requiredIf: { field: 'status', is: 'Available' } },
      { id: 'citizenMobile', type: 'phone', label: 'Citizen mobile number', requiredIf: { field: 'status', is: 'Available' } },
      { id: 'address', type: 'textarea', label: 'Site number with address', placeholder: '#1234/4th Main, 1st Cross, Balaji Layout, Hongasandra' },
    ],
  },
  {
    id: 'waste-violation',
    slug: 'mixed-waste',
    // Being tried out by super admins before it is rolled out to field teams.
    superAdminOnly: true,
    version: 2,
    title: 'Mixed Waste Report',
    titleField: 'address',
    description: 'A live photo of the waste and whether it is mixed or segregated is enough. Add the house to track it over visits.',
    fields: [
      {
        id: 'wastePhoto',
        type: 'photo',
        label: 'Photo of the waste',
        help: 'Take it live: location and time are stamped on it.',
        required: true,
        min: 1,
        max: 3,
      },
      { id: 'waste', type: 'choice', label: 'What is the waste?', required: true, options: [MIXED, SEGREGATED] },
      {
        id: 'location',
        type: 'location',
        fromPhoto: 'wastePhoto',
        map: true,
        label: 'Location',
        help: 'Taken from the photo. Use your location or the map if it is not where the waste is.',
        required: true,
      },
      {
        id: 'address',
        type: 'textarea',
        geocodeFrom: 'location',
        label: 'Address / landmark',
        placeholder: '#1234/4th Main, 1st Cross, Balaji Layout, near the temple',
        requiredIf: NEW,
      },
      {
        id: 'more',
        type: 'section',
        label: 'More details (optional)',
        help: 'Pick or add the house to count its visits, awareness and penalties over time.',
      },
      {
        id: 'house',
        type: 'house',
        near: 'location',
        label: 'House / building',
        help: `Houses already registered within ${HOUSE_NEAR_M} m are listed. Pick one, or add a new one.`,
      },
      { id: 'newHouse', type: 'section', label: 'New house', help: 'The address above is saved with it.', showIf: NEW },
      {
        id: 'buildingType',
        type: 'choice',
        label: 'Type of building',
        required: true,
        options: ['Independent house', 'Multi-storey building', 'Apartment complex', 'Shop / commercial', 'Mixed use (shops and homes)'],
        showIf: NEW,
      },
      { id: 'families', type: 'number', label: 'Number of families / flats', required: true, min: 1, max: 5000, showIf: NEW },
      { id: 'bbmpCode', type: 'text', label: 'BBMP code with marking number', showIf: NEW },
      { id: 'ownerName', type: 'text', label: 'Building owner name', showIf: NEW },
      { id: 'ownerMobile', type: 'phone', label: 'Building owner mobile number', showIf: NEW },
      { id: 'citizenName', type: 'text', label: 'Resident name', showIf: NEW },
      { id: 'citizenMobile', type: 'phone', label: 'Resident mobile number', showIf: NEW },
      { id: 'buildingPhoto', type: 'photo', label: 'Photo of the building', max: 1, showIf: NEW },
      { id: 'awareness', type: 'choice', label: 'Awareness done today?', options: ['Yes', 'No'] },
      { id: 'penalty', type: 'choice', label: 'Penalty imposed today?', options: ['Yes', 'No'], showIf: { field: 'waste', is: MIXED } },
      { id: 'penaltyAmount', type: 'number', label: 'Penalty amount', unit: '₹', min: 0, max: 1_000_000, showIf: { field: 'penalty', is: 'Yes' } },
      { id: 'vehicleNumber', type: 'select', label: 'Vehicle number', options: DEFAULT_VEHICLE_NUMBERS },
      { id: 'remarks', type: 'textarea', label: 'Remarks', placeholder: 'E.g. owner refuses to segregate and says they know a local leader' },
    ],
  },
];

export const formById = (id: string) => FORMS.find((f) => f.id === id);
export const formBySlug = (slug: string) => FORMS.find((f) => f.slug === slug);
/** Whether someone with this Trace role may see and submit a form. */
export const canUseForm = (form: FormDef, role?: string | null) => !form.superAdminOnly || role === 'super_admin';
/** The forms someone with this Trace role may see and submit. */
export const formsFor = (role?: string | null) => FORMS.filter((f) => canUseForm(f, role));
export const OTHER = 'Other';

/**
 * Brings answers saved under an older version of a form up to date, so older entries show and
 * complete correctly. Commercial survey version 2 asked one "Who takes the waste?" question
 * (disposalMethod); version 3 splits it into GBA or private collector (collectorType) and an
 * optional list of other ways the waste is handled (otherDisposal), and "Don't know" as a vendor
 * name became N.A. Version 4 merged "Dry" and "Recyclable" into one dry waste option and dropped
 * the vendor's monthly fee.
 */
export function upgradeAnswers(formId: string, answers: Answers): Answers {
  if (formId !== 'commercial-generator') return answers;
  const { disposalMethod, disposalMethod__other, vendorFee: _fee, ...rest } = answers;
  const next: Answers = { ...rest };
  if (next.vendorName === DONT_KNOW) next.vendorName = NA;
  if (Array.isArray(next.wasteTypes) && next.wasteTypes.some((t) => OLD_DRY.includes(String(t))))
    next.wasteTypes = [...new Set((next.wasteTypes as string[]).map((t) => (OLD_DRY.includes(t) ? DRY_WASTE : t)))];
  if (!('disposalMethod' in answers)) return next;
  const old = String(disposalMethod ?? '');
  if (old === 'GBA collection') next.collectorType ??= GBA;
  else if (old === PRIVATE) next.collectorType ??= PRIVATE;
  else if (old === "Don't know / owner not present") next.collectorType ??= NA;
  else if (OTHER_DISPOSAL.includes(old) || old === OTHER) {
    const list = Array.isArray(next.otherDisposal) ? (next.otherDisposal as string[]) : [];
    next.otherDisposal = [...new Set([...list, old])];
    if (old === OTHER && disposalMethod__other) next.otherDisposal__other ??= disposalMethod__other;
  }
  return next;
}

/** Whether a field is shown, given the answers so far (hidden fields are neither required nor saved). */
export function isVisible(field: Field, answers: Answers, form: FormDef): boolean {
  if (!field.showIf) return true;
  const parent = form.fields.find((f) => f.id === field.showIf!.field);
  if (parent && !isVisible(parent, answers, form)) return false;
  return matches(field.showIf, answers);
}

const matches = (cond: { field: string; is: string | string[] }, answers: Answers) => {
  const raw = answers[cond.field];
  // A house answer matches by its id (NEW_HOUSE or a house).
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) && 'id' in raw ? (raw as HouseAnswer).id : raw;
  const wanted = ([] as string[]).concat(cond.is);
  return Array.isArray(value) ? value.some((v) => wanted.includes(String(v))) : wanted.includes(String(value ?? ''));
};

/** Whether a (visible) field must be answered, given the answers so far. */
export const isRequired = (field: Field, answers: Answers) =>
  field.type !== 'section' &&
  (!!field.required || (!!field.requiredIf && matches(field.requiredIf, answers)) || (!!field.requiredUnless && !matches(field.requiredUnless, answers)));

const isFix = (v: unknown): v is GeoFix => {
  const p = v as GeoFix;
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
};
const blank = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Checks answers against a form. Returns an error per field id, the ids of required questions
 * left blank (`missing`, a subset of `errors`), and the answers to keep (visible fields only,
 * trimmed). Photos are checked for count and location here; the server also checks where they are.
 */
export function validateAnswers(form: FormDef, answers: Answers) {
  const errors: Record<string, string> = {};
  const missing: string[] = [];
  const clean: Answers = {};
  for (const field of form.fields) {
    if (field.type === 'section' || !isVisible(field, answers, form)) continue;
    let value = answers[field.id];
    const otherText = typeof answers[`${field.id}__other`] === 'string' ? (answers[`${field.id}__other`] as string).trim().slice(0, 200) : '';
    if (typeof value === 'string') value = value.trim();
    if (blank(value)) {
      if (isRequired(field, answers)) {
        errors[field.id] =
          field.type === 'photo' ? 'Take at least one photo' : field.type === 'location' ? 'Capture the location' : field.type === 'house' ? 'Pick a house, or add a new one' : 'This is required';
        missing.push(field.id);
      }
      continue;
    }
    const fail = (message: string) => void (errors[field.id] = message);
    switch (field.type) {
      case 'text':
      case 'textarea':
      case 'street':
        if (typeof value !== 'string') fail('Enter text');
        else if (value.length > (field.type === 'text' ? 300 : 3000)) fail('Too long');
        else clean[field.id] = value;
        break;
      case 'phone':
        if (typeof value !== 'string' || !/^[6-9]\d{9}$/.test(value)) fail('Enter a 10-digit mobile number');
        else clean[field.id] = value;
        break;
      case 'date':
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Enter a date');
        else clean[field.id] = value;
        break;
      case 'time':
        if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) fail('Enter a time');
        else clean[field.id] = value;
        break;
      case 'number': {
        const n = typeof value === 'number' ? value : Number(value);
        if (!Number.isFinite(n)) fail('Enter a number');
        else if (field.min != null && n < field.min) fail(`Must be at least ${field.min}`);
        else if (field.max != null && n > field.max) fail(`Must be at most ${field.max}`);
        else clean[field.id] = n;
        break;
      }
      case 'choice':
      case 'select':
        if (typeof value !== 'string' || !(field.options.includes(value) || (field.other && value === OTHER))) fail('Choose an option');
        else if (value === OTHER && !otherText) fail('Describe "Other"');
        else {
          clean[field.id] = value;
          if (value === OTHER) clean[`${field.id}__other`] = otherText;
        }
        break;
      case 'multi':
        if (!Array.isArray(value) || value.some((v) => !(field.options.includes(v) || (field.other && v === OTHER)))) fail('Choose from the list');
        else if (value.includes(OTHER) && !otherText) fail('Describe "Other"');
        else {
          clean[field.id] = [...new Set(value as string[])];
          if (value.includes(OTHER)) clean[`${field.id}__other`] = otherText;
        }
        break;
      case 'photo': {
        const list = Array.isArray(value) ? value : [];
        if (field.min && list.length < field.min) fail(`Take at least ${field.min} photo${field.min === 1 ? '' : 's'}`);
        else if (list.length > (field.max ?? 10)) fail(`At most ${field.max ?? 10} photos`);
        else if (list.some((p) => !isFix(p))) fail('Every photo needs a location. Retake it with location turned on.');
        else
          clean[field.id] = list.map((p: PhotoAnswer & { blob?: unknown; key?: string }) => {
            const { lat, lng, accuracyM, capturedAt, path, url } = p;
            // Keep draft-only properties (the photo itself) on the client; the server gets only these.
            return { ...p, lat, lng, accuracyM: accuracyM ?? null, capturedAt: Number(capturedAt) || 0, ...(path ? { path } : {}), ...(url ? { url } : {}) };
          });
        break;
      }
      case 'house': {
        const id = (value as HouseAnswer)?.id;
        if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(id)) fail('Pick a house, or add a new one');
        else clean[field.id] = id === NEW_HOUSE ? { id } : { id, ...(typeof (value as HouseAnswer).label === 'string' ? { label: (value as HouseAnswer).label!.slice(0, 300) } : {}) };
        break;
      }
      case 'location':
        if (!isFix(value)) fail('Capture the location');
        else {
          const source = (value as LocationAnswer).source;
          clean[field.id] = { lat: value.lat, lng: value.lng, accuracyM: value.accuracyM ?? null, ...(source && LOCATION_SOURCES.includes(source) ? { source } : {}) };
        }
        break;
    }
  }
  return { errors, missing, clean };
}

/** Labels of the required questions a report still has no answer for. */
export const missingLabels = (form: FormDef, missing: string[]) =>
  missing.map((id) => (form.fields.find((f) => f.id === id) as { label?: string } | undefined)?.label ?? id);

/** Metres between two points (haversine). */
export function distanceM(a: GeoFix, b: GeoFix) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** A readable one-line value for tables and CSV. */
export function answerText(field: Field, answers: Answers): string {
  const v = answers[field.id];
  if (v == null || field.type === 'section') return '';
  if (field.type === 'photo') return `${(v as unknown[]).length} photo(s)`;
  if (field.type === 'location') return `${(v as GeoFix).lat.toFixed(6)}, ${(v as GeoFix).lng.toFixed(6)}`;
  if (field.type === 'house') return (v as HouseAnswer).id === NEW_HOUSE ? 'New house' : ((v as HouseAnswer).label ?? (v as HouseAnswer).id);
  const other = answers[`${field.id}__other`];
  const list = Array.isArray(v) ? v.map(String) : [String(v)];
  return list.map((x) => (x === OTHER && other ? `Other: ${other}` : x)).join('; ');
}
