import { signOut } from 'firebase/auth';
import { label } from '@shared/schemas';
import { auth, useAuth } from '@/lib';
import { AccessNotes, ProfileForm } from '@/profile';

export default function Profile() {
  const { user, role } = useAuth();
  return (
    <div className="narrow">
      <h1>Profile</h1>
      <p className="muted">
        Signed in as <b>{user?.email}</b>
        {role ? `. Trace access: ${label(role)}` : ''}.
      </p>
      <AccessNotes />
      <ProfileForm />
      <p>
        <button className="big" style={{ width: '100%' }} onClick={() => signOut(auth)}>
          Sign out
        </button>
      </p>
    </div>
  );
}
