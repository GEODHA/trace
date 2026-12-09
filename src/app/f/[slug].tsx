// A form's shareable link. Anyone can read the form; filling it in needs a sign-in and a profile.
// Signed in, the link always opens the person's unfinished draft of this form, or a fresh one.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { canUseForm, formBySlug } from '@shared/forms';
import { drafts } from '@/drafts';
import { FormFields } from '@/form';
import { FormEditor, FormHeader, FormShell, Recorded, startDraft, useFormMenu, useFormTitle } from '@/gform';
import { useAuth } from '@/lib';
import { ProfileForm } from '@/profile';
import { SignIn } from '@/signin';
import { Wait } from '@/ui';

export default function FormLink() {
  const { slug = '' } = useLocalSearchParams<{ slug: string }>();
  const form = formBySlug(slug);
  const { status, user, profile, role } = useAuth();
  const [draftId, setDraftId] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>();
  // A form being tried out by super admins (superAdminOnly) shows nothing to anyone else, not even its name.
  const allowed = !!form && canUseForm(form, role);
  const menu = useFormMenu(allowed ? form : undefined);
  useFormTitle(allowed ? form : undefined);

  const uid = user?.uid;
  const ready = status === 'ready' && !!profile && allowed;
  useEffect(() => {
    if (!form || !ready || !uid || sent || draftId) return;
    let live = true;
    drafts
      .mine(uid)
      .then((list) => list.find((d) => d.formId === form.id && !d.reportId) ?? startDraft(uid, form, profile!))
      .then((d) => live && setDraftId(d.id), setError);
    return () => {
      live = false;
    };
  }, [form, ready, uid, sent, draftId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (form && !allowed && status === 'signedOut')
    return (
      <FormShell menu={menu}>
        <SignIn title="Sign in to open this form" />
      </FormShell>
    );
  if (!form || (!allowed && status !== 'loading'))
    return (
      <FormShell menu={menu}>
        <FormHeader title="Form not found" intro={<p className="muted">Check the link, or ask the person who shared it for a new one.</p>} />
      </FormShell>
    );

  if (ready && sent)
    return (
      <FormShell menu={menu}>
        <Recorded form={form} onAnother={() => setSent(false)} />
      </FormShell>
    );
  if (ready && draftId)
    return (
      <FormEditor
        draftId={draftId}
        onSubmitted={() => (setDraftId(null), setSent(true))}
        onCleared={() => setDraftId(null)}
      />
    );

  return (
    <FormShell menu={menu}>
      <FormHeader title={form.title} intro={<p className="muted">{form.description}</p>} />
      {status === 'loading' || (ready && !draftId) ? (
        <Wait error={error} />
      ) : status === 'signedOut' ? (
        <>
          <SignIn title="Sign in to fill in this form" />
          {/* The questions, read-only, so people know what they will be asked. */}
          <div className="fields gpreview" aria-disabled="true">
            <FormFields form={form} answers={{}} disabled />
          </div>
        </>
      ) : (
        <section className="gcard">
          <h2>Before you start</h2>
          <p className="muted small">Signed in as {user?.email}. Your details go with every report.</p>
          <ProfileForm submitText="Continue" />
        </section>
      )}
    </FormShell>
  );
}
