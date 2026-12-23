// The focused form view, modelled on Google Forms: a slim bar with a collapsed menu, a header card,
// one card per question and a Submit button. Used by public form links (/f/{slug}) and by drafts
// opened from the app (/report/{id}).
import { Link, router } from 'expo-router';
import { signOut } from 'firebase/auth';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { distanceM, formById, missingLabels, upgradeAnswers, validateAnswers, type FormDef, type GeoFix } from '@shared/forms';
import { WARDS, type ProfileDoc, type ReportDoc, type WardId } from '@shared/schemas';
import { drafts, submitDraft, type Draft } from './drafts';
import { FormFields } from './form';
import { auth, errorMessage, homeFor, lastVehicle, load, toast, useAuth } from './lib';
import { Err, Icon, Wait } from './ui';

/** Entries this close to a new one are probably the same place. */
const NEARBY_M = 50;
const APP_TITLE = 'GEODHA Trace';

export const formLink = (form: FormDef) => `${window.location.origin}/f/${form.slug}`;

/** Sets the browser tab to the form's name while it is open. */
export function useFormTitle(form?: FormDef) {
  useEffect(() => {
    if (!form) return;
    document.title = `${form.title} · ${APP_TITLE}`;
    return () => void (document.title = APP_TITLE);
  }, [form]);
}

async function copyLink(form: FormDef) {
  const url = formLink(form);
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: form.title, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    }
  } catch {
    // Cancelled share sheet, or no clipboard access: show the link to copy by hand.
    window.prompt('Copy this link', url);
  }
}

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean } | null | false | undefined;

/** The one control on the bar: a menu button that opens a short list of actions. */
function Menu({ items }: { items: MenuItem[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => ref.current?.open && !ref.current.contains(e.target as Node) && (ref.current.open = false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const shown = items.filter((i) => !!i);
  if (!shown.length) return null;
  return (
    <details ref={ref} className="gmenu">
      <summary aria-label="Menu">
        <Icon name="menu" />
      </summary>
      <div className="gmenu-list" role="menu">
        {shown.map((i) => (
          <button
            key={i.label}
            type="button"
            role="menuitem"
            className={i.danger ? 'danger' : ''}
            onClick={() => {
              ref.current!.open = false;
              i.onSelect();
            }}
          >
            {i.label}
          </button>
        ))}
      </div>
    </details>
  );
}

/** Standard menu entries for a form, signed in or not. */
export function useFormMenu(form?: FormDef, extra: MenuItem[] = []): MenuItem[] {
  const { status, role } = useAuth();
  const signedIn = status === 'ready' || status === 'needsProfile';
  return [
    form && { label: 'Copy form link', onSelect: () => void copyLink(form) },
    status === 'ready' && { label: 'My reports and drafts', onSelect: () => router.push('/report') },
    status === 'ready' && role && role !== 'supervisor' && { label: 'Open Trace', onSelect: () => router.push(homeFor(role)) },
    ...extra,
    signedIn && { label: 'Sign out', onSelect: () => void signOut(auth) },
  ];
}

const MenuContext = createContext<MenuItem[]>([]);

/** The page around a form. No branding: the only control is the menu in the header card. */
export function FormShell({ menu, children }: { menu: MenuItem[]; children: ReactNode }) {
  return (
    <MenuContext.Provider value={menu}>
      <div className="page gform-page">
        <main className="gform">{children}</main>
      </div>
    </MenuContext.Provider>
  );
}

/**
 * The card at the top of a form: the title and a short line under it (the description unless
 * `intro` says otherwise), with the menu button beside the title. `children` go below.
 */
export function FormHeader({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  const menu = useContext(MenuContext);
  return (
    <section className="gcard ghead">
      <div className="ghead-top">
        <div className="ghead-title">
          <h1>{title}</h1>
          {intro}
        </div>
        <Menu items={menu} />
      </div>
      {children}
    </section>
  );
}

function AccountLine({ saved }: { saved?: 'saved' | 'saving' | 'error' }) {
  const email = useAuth((s) => s.user?.email);
  return (
    <div className="gaccount">
      <span>
        <b>{email}</b>{' '}
        <button type="button" className="link" onClick={() => void signOut(auth)}>
          Switch account
        </button>
      </span>
      {saved ? <span className={saved === 'error' ? 'error' : 'muted'}>{saved === 'saved' ? 'Draft saved' : saved === 'saving' ? 'Saving…' : 'Could not save'}</span> : null}
    </div>
  );
}

/** A new draft of a form, with what we already know about the person filled in. */
export async function startDraft(uid: string, form: FormDef, profile: ProfileDoc) {
  const draft = drafts.create(uid, form.id, profile.ward);
  // A link worker filling the building survey is the link worker on it.
  if (form.id === 'building-owner' && profile.role === 'link_worker') draft.answers.linkWorker = profile.name;
  // Crews use the same vehicle every day.
  if (form.id === 'waste-violation' && lastVehicle.get()) draft.answers.vehicleNumber = lastVehicle.get();
  await drafts.put(draft);
  return draft;
}

/** Shown after a new response is submitted, as Google Forms does. */
export function Recorded({ form, onAnother }: { form: FormDef; onAnother: () => void }) {
  const role = useAuth((s) => s.role);
  return (
    <FormHeader title={form.title} intro={<p>Your response has been recorded.</p>}>
      <p className="gactions-inline">
        <button type="button" className="link" onClick={onAnother}>
          Submit another response
        </button>
        <Link href={homeFor(role)}>Go to Trace</Link>
      </p>
    </FormHeader>
  );
}

/**
 * Fills in one draft. Every change is saved on the phone. `onSubmitted` runs after a new report is
 * sent; an update to an existing entry returns to the Complete tab instead.
 */
export function FormEditor({ draftId, onSubmitted, onCleared }: { draftId: string; onSubmitted: (form: FormDef) => void; onCleared: () => void }) {
  const uid = useAuth((s) => s.user!.uid);
  const canComplete = useAuth((s) => s.canComplete);
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<unknown>();
  const [saved, setSaved] = useState<'saved' | 'saving' | 'error'>('saved');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [nearby, setNearby] = useState<(ReportDoc & { m: number })[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<Draft | null>(null);

  useEffect(() => {
    setDraft(undefined);
    // Drafts started under an older version of the form are brought up to date.
    drafts.get(draftId).then((d) => setDraft(d && d.uid === uid ? { ...d, answers: upgradeAnswers(d.formId, d.answers) } : null), setLoadError);
  }, [draftId, uid]);

  // Write the latest version before the page goes away.
  useEffect(() => {
    const flush = () => {
      clearTimeout(timer.current);
      if (latest.current) void drafts.put(latest.current);
    };
    window.addEventListener('pagehide', flush);
    return () => (window.removeEventListener('pagehide', flush), flush());
  }, []);

  // A new commercial survey: once located, look for entries already made within 50 m. Only people
  // who may complete entries can read others' entries, so the check is skipped for everyone else.
  const form = draft ? formById(draft.formId) : undefined;
  const fix = draft?.answers.location as GeoFix | undefined;
  useEffect(() => {
    if (!draft || draft.reportId || !form?.editable || !fix || !canComplete) return setNearby([]);
    let live = true;
    load
      .commercial(draft.ward)
      .then((all) => {
        if (!live) return;
        const near = all
          .filter((r) => r.location)
          .map((r) => ({ ...r, m: Math.round(distanceM(fix, r.location!)) }))
          .filter((r) => r.m <= NEARBY_M)
          .sort((a, b) => a.m - b.m);
        setNearby(near.slice(0, 3));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [draft?.ward, fix?.lat, fix?.lng, canComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  const editing = !!draft?.reportId;
  const clear = async () => {
    if (!draft) return;
    if (!window.confirm(editing ? 'Discard your changes to this entry?' : 'Clear all answers and photos from this form? This cannot be undone.')) return;
    clearTimeout(timer.current);
    latest.current = null;
    await drafts.remove(draft.id);
    if (editing) router.replace('/complete');
    else onCleared();
  };
  const menu = useFormMenu(form, [draft && { label: editing ? 'Discard changes' : 'Clear form', onSelect: () => void clear(), danger: true }]);
  useFormTitle(form);

  if (draft === undefined)
    return (
      <FormShell menu={menu}>
        <Wait error={loadError} />
      </FormShell>
    );
  if (!draft || !form)
    return (
      <FormShell menu={menu}>
        <FormHeader title="Draft not found" intro={<p className="muted">This draft is not on this phone. It may have been submitted already.</p>}>
          <p className="gactions-inline">
            <Link href="/report">My reports and drafts</Link>
          </p>
        </FormHeader>
      </FormShell>
    );

  const { missing } = validateAnswers(form, draft.answers);

  const persist = (next: Draft, now = false) => {
    setDraft(next);
    latest.current = next;
    setSaved('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () =>
        drafts.put(next).then(
          () => setSaved('saved'),
          () => setSaved('error'),
        ),
      now ? 0 : 400,
    );
  };
  const set = (key: string, value: unknown) => {
    // Build on the latest draft: some answers arrive later (address lookup) and must not undo edits made meanwhile.
    const base = latest.current?.id === draft.id ? latest.current : draft;
    persist({ ...base, answers: { ...base.answers, [key]: value } }, Array.isArray(value) || (!!value && typeof value === 'object'));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  const submit = async () => {
    setSubmitError('');
    const { errors: found, missing: blank } = validateAnswers(form, draft.answers);
    // Updates may leave questions blank (owner away); new reports must answer them all.
    const blocking = editing ? Object.fromEntries(Object.entries(found).filter(([k]) => !blank.includes(k))) : found;
    setErrors(blocking);
    const first = form.fields.find((f) => blocking[f.id]);
    if (first) {
      document.getElementById(`field-${first.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setSubmitError(editing ? 'Some answers need correcting.' : 'Some answers need attention. "Don’t know" is a valid answer.');
      return;
    }
    if (editing && blank.length && !window.confirm(`${blank.length} question${blank.length === 1 ? ' is' : 's are'} still blank. Save what you have?`)) return;
    if (!navigator.onLine) {
      setSubmitError('No internet connection. Your answers are saved on this phone; submit when you have signal.');
      return;
    }
    clearTimeout(timer.current);
    // A phone that cannot save the draft can still send it.
    await drafts.put(draft).catch(() => {});
    try {
      await submitDraft(draft, setProgress);
      lastVehicle.set(draft.answers.vehicleNumber);
      latest.current = null;
      if (editing) {
        toast('Update saved');
        router.replace('/complete');
      } else onSubmitted(form);
    } catch (e) {
      const message = errorMessage(e);
      const failed = { ...draft, lastError: message };
      const kept = await drafts.put(failed).then(
        () => true,
        () => false,
      );
      setSaved(kept ? 'saved' : 'error');
      setSubmitError(`${message} ${kept ? 'Your answers are still saved on this phone.' : 'Your answers could not be saved on this phone. Keep this page open and try again.'}`);
      setDraft(failed);
    } finally {
      setProgress('');
    }
  };

  const switchTo = async (report: ReportDoc) => {
    if (!window.confirm(`Update "${report.title ?? 'this entry'}" instead? This new draft will be deleted.`)) return;
    clearTimeout(timer.current);
    latest.current = null;
    const edit = await drafts.forReport(uid, report);
    await drafts.remove(draft.id);
    router.replace({ pathname: '/report/[id]', params: { id: edit.id } });
  };

  return (
    <FormShell menu={menu}>
      <FormHeader
        title={editing ? (draft.title ?? 'Update entry') : form.title}
        intro={
          editing ? (
            <p className={missing.length ? 'warn' : 'ok'}>{missing.length ? `Still missing: ${missingLabels(form, missing).join(', ')}.` : 'All required questions are answered.'}</p>
          ) : (
            <p className="muted">{form.description}</p>
          )
        }
      >
        <hr />
        <AccountLine saved={saved} />
        <p className="req small">* Indicates required question</p>
      </FormHeader>

      {nearby.length ? (
        <div className="nearby">
          <b>Already surveyed nearby?</b>
          {nearby.map((r) => (
            <div key={r.id} className="nearby-row">
              <span>
                {r.title ?? 'No name'} <span className="muted">· {r.m} m away</span>
              </span>
              <button type="button" onClick={() => void switchTo(r)}>
                Update that one
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="fields">
        <div className="field">
          <label className="field-label" htmlFor="ward">
            Ward<span className="req"> *</span>
          </label>
          <select id="ward" value={draft.ward} disabled={!!progress} onChange={(e) => persist({ ...draft, ward: e.target.value as WardId })}>
            {WARDS.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </select>
        </div>
        <FormFields form={form} answers={draft.answers} set={set} errors={errors} missing={editing ? missing : []} ward={draft.ward} autoLocate={!editing} disabled={!!progress} />
      </div>

      <Err>{submitError}</Err>
      {progress ? <p className="muted">{progress}</p> : null}
      <div className="gactions">
        <button className="primary" disabled={!!progress} onClick={() => void submit()}>
          {progress ? 'Sending…' : editing ? 'Save update' : 'Submit'}
        </button>
        <button type="button" className="link" disabled={!!progress} onClick={() => void clear()}>
          {editing ? 'Discard changes' : 'Clear form'}
        </button>
      </div>
      <p className="gfoot muted small">Answers save on this phone as you go.</p>
    </FormShell>
  );
}
