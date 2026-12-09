import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { distanceM, formById, missingLabels, validateAnswers, type GeoFix } from '@shared/forms';
import { WARDS, type ReportDoc, type WardId } from '@shared/schemas';
import { drafts, submitDraft, type Draft } from '@/drafts';
import { FormFields } from '@/form';
import { errorMessage, lastVehicle, load, toast, useAuth } from '@/lib';
import { Err, Wait } from '@/ui';

/** Entries this close to a new one are probably the same place. */
const NEARBY_M = 50;

export default function FillReport() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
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
    drafts.get(id).then((d) => setDraft(d && d.uid === uid ? d : null), setLoadError);
  }, [id, uid]);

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

  if (draft === undefined) return <Wait error={loadError} />;
  if (!draft || !form)
    return (
      <p>
        <Link href="/report">← Report</Link>
        <br />
        This draft is not on this phone. It may have been submitted already.
      </p>
    );

  const editing = !!draft.reportId;
  const back = editing ? '/complete' : '/report';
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
    const base = latest.current ?? draft;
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
      setSubmitError('No internet connection. Your work is saved on this phone; send it when you have signal.');
      return;
    }
    clearTimeout(timer.current);
    try {
      await drafts.put(draft);
      await submitDraft(draft, setProgress);
      lastVehicle.set(draft.answers.vehicleNumber);
      latest.current = null;
      toast(editing ? 'Update saved' : 'Report submitted');
      router.replace(back);
    } catch (e) {
      const message = errorMessage(e);
      setSubmitError(`${message} Your work is still saved on this phone.`);
      const failed = { ...((await drafts.get(draft.id)) ?? draft), lastError: message };
      await drafts.put(failed).catch(() => {});
      setDraft(failed);
    } finally {
      setProgress('');
    }
  };

  const discard = async () => {
    if (!window.confirm(editing ? 'Discard your changes?' : 'Delete this draft and its photos? This cannot be undone.')) return;
    clearTimeout(timer.current);
    latest.current = null;
    await drafts.remove(draft.id);
    router.replace(back);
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
    <div className="narrow">
      <p className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href={back}>← {editing ? 'Complete data' : 'Report'}</Link>
        <span className={saved === 'error' ? 'error' : 'muted'}>
          {saved === 'saved' ? '✓ Saved on this phone' : saved === 'saving' ? 'Saving…' : 'Could not save the draft'}
        </span>
      </p>
      <h1>{editing ? (draft.title ?? 'Update entry') : form.title}</h1>
      {editing ? (
        <p className={missing.length ? 'warn' : 'ok'}>
          {missing.length ? `Still missing: ${missingLabels(form, missing).join(', ')}.` : 'All required questions are answered.'} Change anything that is wrong.
        </p>
      ) : (
        <p className="muted">{form.description}</p>
      )}

      {nearby.length ? (
        <div className="card nearby">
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

      <section className="grid1">
        <label>
          Ward
          <select value={draft.ward} onChange={(e) => persist({ ...draft, ward: e.target.value as WardId })}>
            {WARDS.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <FormFields
          form={form}
          answers={draft.answers}
          set={set}
          errors={errors}
          missing={editing ? missing : []}
          ward={draft.ward}
          autoLocate={!editing}
          disabled={!!progress}
        />
      </section>
      <Err>{submitError}</Err>
      {progress ? <p className="muted">{progress}</p> : null}
      <div className="sticky-actions">
        <button className="primary big" disabled={!!progress} onClick={() => void submit()}>
          {progress ? 'Sending…' : editing ? 'Save update' : 'Submit report'}
        </button>
      </div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', margin: '4px 0 24px' }}>
        <button disabled={!!progress} onClick={() => router.replace(back)}>
          Finish later
        </button>
        <button className="error link" disabled={!!progress} onClick={() => void discard()}>
          {editing ? 'Discard changes' : 'Delete draft'}
        </button>
      </div>
    </div>
  );
}
