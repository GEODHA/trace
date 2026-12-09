import { Link, Redirect } from 'expo-router';
import { signOut } from 'firebase/auth';
import { formsFor } from '@shared/forms';
import { auth, homeFor, useAuth } from '@/lib';
import { ProfileForm } from '@/profile';
import { SignIn } from '@/signin';
import { Icon } from '@/ui';

export default function Index() {
  const { status, role, user } = useAuth();
  if (status === 'ready') return <Redirect href={homeFor(role)} />;
  return (
    <div className="page">
      <main className="narrow">
        <header className="brand">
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
            <FormLinks />
          </>
        )}
      </main>
    </div>
  );
}

/** Each form opens at its shareable link, where anyone can read it before signing in. */
function FormLinks() {
  const role = useAuth((s) => s.role);
  return (
    <>
      <h2 className="preview-title">Forms</h2>
      <ul className="link-list">
        {formsFor(role).map((f) => (
          <li key={f.id}>
            <Link href={`/f/${f.slug}`}>
              <span>
                <b>{f.title}</b>
                <span className="muted small">{f.description}</span>
              </span>
              <Icon name="arrow" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
