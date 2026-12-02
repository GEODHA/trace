import { DEFAULT_VEHICLE_NUMBERS } from './schemas';

// Field reporting forms. Each form is data: the app renders it, saves drafts of it, and the
// traceSubmitReport function validates submissions against the same definition.
// To change a form, edit it here and bump its `version`; old submissions keep the version they used.

export interface GeoFix {
  lat: number;
  lng: number;
  accuracyM: number | null;
}

/** A photo taken live in the app, stamped with where and when it was taken. */
export interface PhotoAnswer extends GeoFix {
  path: string;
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
}
export type Field =
  | (Base & { type: 'text' | 'textarea' | 'phone' | 'date' | 'time'; placeholder?: string })
  | (Base & { type: 'number'; min?: number; max?: number; unit?: string })
  | (Base & { type: 'choice' | 'select'; options: string[]; other?: boolean })
  | (Base & { type: 'multi'; options: string[]; other?: boolean })
  | (Base & { type: 'photo'; min?: number; max?: number })
  | (Base & { type: 'location' })
  | { type: 'section'; id: string; label: string; help?: string; showIf?: Base['showIf'] };

export interface FormDef {
  id: string;
  version: number;
  title: string;
  description: string;
  fields: Field[];
}

export type Answers = Record<string, unknown>;


export const FORMS: FormDef[] = [
  {
    id: 'commercial-generator',
    version: 1,
    title: 'Commercial Waste Generator Survey',
    description: 'Field survey to map commercial waste generators. One response per shop or establishment.',
    fields: [
      {
        id: 'shopPhoto',
        type: 'photo',
        label: 'Photo of the shop front',
        help: 'Make sure the photo clearly shows the shop front and signboard. Location and time are stamped on it automatically.',
        required: true,
        min: 1,
        max: 1,
      },
      { id: 'landmark', type: 'text', label: 'Location - Nearest landmark / street name', required: true },
      { id: 'shopName', type: 'text', label: 'Name of the shop / establishment' },
      {
        id: 'businessType',
        type: 'choice',
        label: 'Type of business',
        options: [
          'Grocery / Kirana',
          'Restaurant / Hotel',
          'Bakery / Sweet shop',
          'Salon / Beauty parlour',
          'Medical store / Pharmacy',
          'Clinic / Hospital',
          'Fruit and vegetable vendor',
          'Meat / Fish shop',
          'Office',
        ],
        other: true,
      },
      {
        id: 'wasteTypes',
        type: 'multi',
        label: 'Types of waste generated',
        options: ['Wet / organic', 'Dry', 'Recyclable (paper, plastic, cardboard, metal, glass)', 'Sanitary', 'Hazardous / biomedical', 'E-waste', 'Other'],
      },
      {
        id: 'quantityPerDay',
        type: 'choice',
        label: 'Approximate quantity of waste generated per day',
        options: ['Less than 2 kg', '2 to 5 kg', '5 to 10 kg', '10 to 25 kg', '25 to 50 kg', 'More than 50 kg'],
      },
      { id: 'disposalMethod', type: 'choice', label: 'Current waste disposal method', required: true, options: ['GBA collection', 'Private vendor', 'Self-disposal', 'Other'] },
      { id: 'vendorName', type: 'text', label: 'Garbage vendor name', showIf: { field: 'disposalMethod', is: 'Private vendor' } },
      { id: 'vendorPhone', type: 'phone', label: 'Garbage vendor contact number', showIf: { field: 'disposalMethod', is: 'Private vendor' } },
      { id: 'collectionFrequency', type: 'choice', label: 'Frequency of waste collection', options: ['Daily', 'Alternate days', 'Twice a week', 'Weekly', 'Irregular'] },
      { id: 'segregation', type: 'choice', label: 'Waste segregation practice', options: ['Fully segregated', 'Partially segregated', 'Mixed waste'] },
      { id: 'remarks', type: 'textarea', label: 'Remarks' },
    ],
  },
  {
    id: 'building-owner',
    version: 1,
    title: 'Survey of Building Owners',
    description: 'Door-to-door survey of buildings, their owners and residents.',
    fields: [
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
      { id: 'photo', type: 'photo', label: 'Photo of the building (optional)', max: 1 },
    ],
  },
];

export const formById = (id: string) => FORMS.find((f) => f.id === id);
export const OTHER = 'Other';

/** Whether a field is shown, given the answers so far (hidden fields are neither required nor saved). */
export function isVisible(field: Field, answers: Answers, form: FormDef): boolean {
  if (!field.showIf) return true;
  const parent = form.fields.find((f) => f.id === field.showIf!.field);
  if (parent && !isVisible(parent, answers, form)) return false;
  return matches(field.showIf, answers);
}

const matches = (cond: { field: string; is: string | string[] }, answers: Answers) => {
  const value = answers[cond.field];
  const wanted = ([] as string[]).concat(cond.is);
  return Array.isArray(value) ? value.some((v) => wanted.includes(String(v))) : wanted.includes(String(value ?? ''));
};

/** Whether a (visible) field must be answered, given the answers so far. */
export const isRequired = (field: Field, answers: Answers) =>
  field.type !== 'section' && (!!field.required || (!!field.requiredIf && matches(field.requiredIf, answers)));

const isFix = (v: unknown): v is GeoFix => {
  const p = v as GeoFix;
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
};
const blank = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Checks answers against a form. Returns an error per field id, and the answers to keep
 * (visible fields only, trimmed). Photos are checked for count and location here; the server
 * also checks their storage paths.
 */
export function validateAnswers(form: FormDef, answers: Answers) {
  const errors: Record<string, string> = {};
  const clean: Answers = {};
  for (const field of form.fields) {
    if (field.type === 'section' || !isVisible(field, answers, form)) continue;
    let value = answers[field.id];
    const otherText = typeof answers[`${field.id}__other`] === 'string' ? (answers[`${field.id}__other`] as string).trim().slice(0, 200) : '';
    if (typeof value === 'string') value = value.trim();
    if (blank(value)) {
      if (isRequired(field, answers)) errors[field.id] = field.type === 'photo' ? 'Take at least one photo' : 'This is required';
      continue;
    }
    const fail = (message: string) => void (errors[field.id] = message);
    switch (field.type) {
      case 'text':
      case 'textarea':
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
        else clean[field.id] = list;
        break;
      }
      case 'location':
        if (!isFix(value)) fail('Capture the location');
        else clean[field.id] = { lat: value.lat, lng: value.lng, accuracyM: value.accuracyM ?? null };
        break;
    }
  }
  return { errors, clean };
}

/** A readable one-line value for tables and CSV. */
export function answerText(field: Field, answers: Answers): string {
  const v = answers[field.id];
  if (v == null || field.type === 'section') return '';
  if (field.type === 'photo') return `${(v as unknown[]).length} photo(s)`;
  if (field.type === 'location') return `${(v as GeoFix).lat.toFixed(6)}, ${(v as GeoFix).lng.toFixed(6)}`;
  const other = answers[`${field.id}__other`];
  const list = Array.isArray(v) ? v.map(String) : [String(v)];
  return list.map((x) => (x === OTHER && other ? `Other: ${other}` : x)).join('; ');
}
