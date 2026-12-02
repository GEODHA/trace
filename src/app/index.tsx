import { Redirect } from 'expo-router';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { useState } from 'react';
import { FORMS } from '@shared/forms';
import { auth, homeFor, useAction, useAuth } from '@/lib';
import { FormFields } from '@/form';
import { ProfileForm } from '@/profile';
import { Err } from '@/ui';

const AUTH_ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/email-already-in-use': 'An account already uses this email. Sign in instead, or use Google.',
  'auth/weak-password': 'Use a password of at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'The browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This website is not yet allowed to sign in. Add its domain in Firebase Authentication settings.',
};

const GoogleLogo = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export default function Index() {
  const { status, role, user } = useAuth();
  if (status === 'ready') return <Redirect href={homeFor(role)} />;
  return (
    <div className="page">
      <main className="narrow">
        <header className="brand">
          {/* The logo artwork is dark on light, so it sits on a paper chip in both themes. */}
          <span className="logo-chip">
            <img src="/brand/geodha-logo.png" alt="GEODHA" width={204} height={68} />
          </span>
          <h1>
            Trace<span className="dot-accent">.</span>
          </h1>
          <p className="lede">Field reporting for ward sanitation teams.</p>
        </header>
        {status === 'loading' ? (
          <p className="muted">Loading…</p>
        ) : status === 'needsProfile' ? (
          <>
            <h2>Set up your profile</h2>
            <p className="muted">
              Signed in as <b>{user?.email}</b>. Needed once.
            </p>
            <ProfileForm submitText="Start reporting" />
            <p>
              <button className="link" onClick={() => signOut(auth)}>
                Use a different account
              </button>
            </p>
          </>
        ) : (
          <>
            <SignIn />
            <Preview />
          </>
        )}
      </main>
    </div>
  );
}

function SignIn() {
  const { busy, error, run } = useAction((e) => AUTH_ERRORS[(e as { code: string }).code] ?? (e as Error).message);
  const [mode, setMode] = useState<'google' | 'signin' | 'signup'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const clean = email.trim().toLowerCase();

  return (
    <section className="signin">
      <h2>Sign in</h2>
      <button
        type="button"
        className="google"
        disabled={busy}
        onClick={() => run(() => signInWithPopup(auth, new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' })))}
      >
        <GoogleLogo /> Sign in with Google
      </button>
      {mode === 'google' ? (
        <>
          <Err>{error}</Err>
          <button type="button" className="link small" onClick={() => setMode('signin')}>
            Sign in with email and password instead
          </button>
        </>
      ) : (
        <form
          className="grid1"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => (mode === 'signup' ? createUserWithEmailAndPassword(auth, clean, password) : signInWithEmailAndPassword(auth, clean, password)));
          }}
        >
          <label>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <Err>{error}</Err>
          {notice ? <p className="ok">{notice}</p> : null}
          <button className="primary" disabled={busy}>
            {mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
          <div className="row small" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="link" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
              {mode === 'signup' ? 'I already have an account' : 'New here? Create an account'}
            </button>
            {mode === 'signin' ? (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() =>
                  clean
                    ? run(async () => {
                        await sendPasswordResetEmail(auth, clean);
                        setNotice(`If ${clean} has an account, we’ve sent it a link to set a password.`);
                      })
                    : setNotice('Enter your email above first.')
                }
              >
                Forgot password?
              </button>
            ) : null}
          </div>
        </form>
      )}
    </section>
  );
}

/** What the forms look like, before signing in. Inputs are disabled. */
function Preview() {
  const [open, setOpen] = useState(FORMS[0]?.id);
  return (
    <>
      <h2 className="preview-title">Forms</h2>
      <p className="muted small">Sign in to fill them in. Drafts save on your phone as you go.</p>
      {FORMS.map((f) => (
        <details key={f.id} className="card preview" open={open === f.id} onToggle={(e) => (e.currentTarget.open ? setOpen(f.id) : null)}>
          <summary>
            <b>{f.title}</b>
            <br />
            <span className="muted">{f.description}</span>
          </summary>
          <FormFields form={f} answers={{}} disabled />
        </details>
      ))}
    </>
  );
}
