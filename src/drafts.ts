// Report drafts live in this browser's IndexedDB, photos included, so nothing is lost when the
// signal drops, the tab is closed or the phone restarts. A draft is deleted once it is submitted.
import { ref, uploadBytes } from 'firebase/storage';
import { formById, type Answers, type GeoFix, type PhotoAnswer } from '@shared/forms';
import type { ReportDoc, WardId } from '@shared/schemas';
import { call, storage, toast } from './lib';

export interface DraftPhoto extends GeoFix {
  key: string;
  /** The JPEG itself. Not a Blob: iOS loses a Blob's data in the background and then cannot save or upload it. */
  bytes: ArrayBuffer;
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
  /** Set when this draft completes or corrects a submitted report instead of adding one. */
  reportId?: string;
  /** The report's name, for the drafts list. */
  title?: string | null;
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

/** Drafts saved before photos were kept as bytes hold Blobs. Reads them into bytes; one that iOS has lost must be retaken. */
async function readOldPhotos(draft: Draft): Promise<Draft> {
  const answers: Answers = { ...draft.answers };
  let lost = 0;
  for (const [id, value] of Object.entries(answers)) {
    if (!Array.isArray(value) || !value.some((p) => p?.blob instanceof Blob)) continue;
    const photos: unknown[] = [];
    for (const item of value) {
      if (!(item?.blob instanceof Blob)) {
        photos.push(item);
        continue;
      }
      const { blob, ...photo } = item;
      try {
        photos.push({ ...photo, bytes: await blob.arrayBuffer() });
      } catch {
        // Already uploaded: the saved copy is enough.
        if (photo.path) photos.push(photo);
        else lost += 1;
      }
    }
    answers[id] = photos;
  }
  if (lost) toast(`${lost} photo${lost === 1 ? '' : 's'} could not be read from this phone. Please take ${lost === 1 ? 'it' : 'them'} again.`);
  return { ...draft, answers };
}

export const drafts = {
  get: async (id: string) => {
    const draft = await tx<Draft | undefined>('readonly', (s) => s.get(id));
    return draft && readOldPhotos(draft);
  },
  put: (draft: Draft) => tx('readwrite', (s) => s.put({ ...draft, updatedAt: Date.now() })),
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)),
  mine: async (uid: string) => (await tx<Draft[]>('readonly', (s) => s.index('uid').getAll(uid))).sort((a, b) => b.updatedAt - a.updatedAt),
  /** A draft that edits a submitted report, reusing one already started on this phone. */
  async forReport(uid: string, report: ReportDoc): Promise<Draft> {
    const existing = (await drafts.mine(uid)).find((d) => d.reportId === report.id);
    if (existing) return existing;
    const draft: Draft = { ...drafts.create(uid, report.formId, report.ward), reportId: report.id, title: report.title, answers: structuredClone(report.answers) };
    await drafts.put(draft);
    return draft;
  },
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

export const isDraftPhoto = (v: unknown): v is DraftPhoto => !!v && typeof v === 'object' && (v as DraftPhoto).bytes instanceof ArrayBuffer;

/** Uploads any photos not yet uploaded, submits (or updates) the report and deletes the draft. */
export async function submitDraft(draft: Draft, onProgress: (text: string) => void) {
  const form = formById(draft.formId);
  if (!form) throw new Error('This form no longer exists.');
  const answers: Answers = { ...draft.answers };
  const photoFields = form.fields.filter((f) => f.type === 'photo');
  // Photos already on the report (when updating) are kept as they are; new ones are uploaded.
  const fresh = photoFields.flatMap((f) => ((answers[f.id] as unknown[] | undefined) ?? []).filter(isDraftPhoto).filter((p) => !p.path));
  let done = 0;
  for (const photo of fresh) {
    onProgress(`Uploading photo ${(done += 1)} of ${fresh.length}…`);
    const path = `reports/${draft.uid}/${draft.id}/${photo.key}.jpg`;
    await uploadBytes(ref(storage, path), photo.bytes, { contentType: 'image/jpeg' });
    photo.path = path;
    // Only saves a repeat upload after a failure, so it must not stop the submission.
    await drafts.put({ ...draft, answers }).catch(() => {});
  }
  for (const field of photoFields) {
    const list = (answers[field.id] as PhotoAnswer[] | undefined) ?? [];
    answers[field.id] = list.map(({ path, url, lat, lng, accuracyM, capturedAt }): PhotoAnswer => ({
      ...(path ? { path } : {}),
      ...(url ? { url } : {}),
      lat,
      lng,
      accuracyM,
      capturedAt,
    }));
  }
  onProgress(draft.reportId ? 'Saving…' : 'Submitting…');
  const result = draft.reportId
    ? await call<{ id: string; missing: string[] }>('UpdateReport', { reportId: draft.reportId, clientId: draft.id, ward: draft.ward, answers })
    : await call<{ id: string; missing?: string[] }>('SubmitReport', { formId: draft.formId, clientId: draft.id, ward: draft.ward, startedAt: draft.startedAt, answers });
  await drafts.remove(draft.id);
  return result;
}
