// Report drafts live in this browser's IndexedDB, photos included, so nothing is lost when the
// signal drops, the tab is closed or the phone restarts. A draft is deleted once it is submitted.
import { ref, uploadBytes } from 'firebase/storage';
import { formById, type Answers, type GeoFix, type PhotoAnswer } from '@shared/forms';
import type { WardId } from '@shared/schemas';
import { call, storage } from './lib';

export interface DraftPhoto extends GeoFix {
  key: string;
  blob: Blob;
  capturedAt: number;
  /** Set once uploaded, so a retried submit does not upload it again. */
  path?: string;
}

export interface Draft {
  id: string;
  uid: string;
  formId: string;
  ward: WardId;
  answers: Answers;
  startedAt: number;
  updatedAt: number;
  /** Why the last submit attempt failed, shown on the draft. */
  lastError?: string;
}

const DB = 'trace-drafts';
const STORE = 'drafts';
let opened: Promise<IDBDatabase> | null = null;

function open() {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('uid', 'uid');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opened = null;
      reject(new Error('This browser cannot save drafts. Turn off private browsing and try again.'));
    };
  });
  return opened;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not save the draft. Is the phone out of storage?'));
  });
}

export const drafts = {
  get: (id: string) => tx<Draft | undefined>('readonly', (s) => s.get(id)),
  put: (draft: Draft) => tx('readwrite', (s) => s.put({ ...draft, updatedAt: Date.now() })),
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)),
  mine: async (uid: string) => (await tx<Draft[]>('readonly', (s) => s.index('uid').getAll(uid))).sort((a, b) => b.updatedAt - a.updatedAt),
  create: (uid: string, formId: string, ward: WardId): Draft => ({
    id: crypto.randomUUID(),
    uid,
    formId,
    ward,
    answers: {},
    startedAt: Date.now(),
    updatedAt: Date.now(),
  }),
};

export const isDraftPhoto = (v: unknown): v is DraftPhoto => !!v && typeof v === 'object' && (v as DraftPhoto).blob instanceof Blob;

/** Uploads any photos not yet uploaded, submits the report and deletes the draft. */
export async function submitDraft(draft: Draft, onProgress: (text: string) => void) {
  const form = formById(draft.formId);
  if (!form) throw new Error('This form no longer exists.');
  const answers: Answers = { ...draft.answers };
  const photoFields = form.fields.filter((f) => f.type === 'photo');
  const total = photoFields.reduce((n, f) => n + ((answers[f.id] as DraftPhoto[] | undefined)?.length ?? 0), 0);
  let done = 0;
  for (const field of photoFields) {
    const list = (answers[field.id] as DraftPhoto[] | undefined) ?? [];
    for (const photo of list) {
      if (!photo.path) {
        onProgress(`Uploading photo ${done + 1} of ${total}…`);
        const path = `reports/${draft.uid}/${draft.id}/${photo.key}.jpg`;
        await uploadBytes(ref(storage, path), photo.blob, { contentType: 'image/jpeg' });
        photo.path = path;
        await drafts.put({ ...draft, answers });
      }
      done += 1;
    }
    answers[field.id] = list.map(({ path, lat, lng, accuracyM, capturedAt }): PhotoAnswer => ({ path: path!, lat, lng, accuracyM, capturedAt }));
  }
  onProgress('Submitting…');
  const result = await call<{ id: string }>('SubmitReport', { formId: draft.formId, clientId: draft.id, ward: draft.ward, startedAt: draft.startedAt, answers });
  await drafts.remove(draft.id);
  return result;
}
