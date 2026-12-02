import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { formById, validateAnswers } from '@shared/forms';
import { WARDS, type WardId } from '@shared/schemas';
import { drafts, submitDraft, type Draft } from '@/drafts';
import { FormFields } from '@/form';
import { errorMessage, toast, useAuth } from '@/lib';
import { Err, Wait } from '@/ui';

export default function FillReport() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const uid = useAuth((s) => s.user!.uid);
  const [draft, setDraft] = useState<Draft | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<unknown>();
  const [saved, setSaved] = useState<'saved' | 'saving' | 'error'>('saved');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState('');
  const [submitError, setSubmitError] = useState('');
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

  if (draft === undefined) return <Wait error={loadError} />;
  const form = draft && formById(draft.formId);
  if (!draft || !form)
    return (
      <p>
        <Link href="/report">← Report</Link>
        <br />
        This draft is not on this phone. It may have been submitted already.
      </p>
    );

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
    persist({ ...draft, answers: { ...draft.answers, [key]: value } }, Array.isArray(value));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  const submit = async () => {
    setSubmitError('');
    const { errors: found } = validateAnswers(form, draft.answers);
    setErrors(found);
    const first = form.fields.find((f) => found[f.id]);
    if (first) {
      document.getElementById(`field-${first.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setSubmitError('Some answers need attention.');
      return;
    }
    if (!navigator.onLine) {
      setSubmitError('No internet connection. Your report is saved on this phone; submit it when you have signal.');
      return;
    }
    clearTimeout(timer.current);
    try {
      await drafts.put(draft);
      await submitDraft(draft, setProgress);
      latest.current = null;
      toast('Report submitted');
      router.replace('/report');
    } catch (e) {
      const message = errorMessage(e);
      setSubmitError(`${message} Your report is still saved on this phone.`);
      const failed = { ...((await drafts.get(draft.id)) ?? draft), lastError: message };
      await drafts.put(failed).catch(() => {});
      setDraft(failed);
    } finally {
      setProgress('');
    }
  };

  const discard = async () => {
    if (!window.confirm('Delete this draft and its photos? This cannot be undone.')) return;
    clearTimeout(timer.current);
    latest.current = null;
    await drafts.remove(draft.id);
    router.replace('/report');
  };

  return (
    <div className="narrow">
      <p className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/report">← Report</Link>
        <span className={saved === 'error' ? 'error' : 'muted'}>
          {saved === 'saved' ? '✓ Draft saved on this phone' : saved === 'saving' ? 'Saving draft…' : 'Could not save the draft'}
        </span>
      </p>
      <h1>{form.title}</h1>
      <p className="muted">{form.description}</p>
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
        <FormFields form={form} answers={draft.answers} set={set} errors={errors} disabled={!!progress} />
      </section>
      <Err>{submitError}</Err>
      {progress ? <p className="muted">{progress}</p> : null}
      <div className="row sticky-actions">
        <button className="primary big" disabled={!!progress} onClick={() => void submit()}>
          {progress ? 'Submitting…' : 'Submit report'}
        </button>
        <button disabled={!!progress} onClick={() => router.replace('/report')}>
          Save and finish later
        </button>
        <button className="error link" disabled={!!progress} onClick={() => void discard()}>
          Delete draft
        </button>
      </div>
    </div>
  );
}
