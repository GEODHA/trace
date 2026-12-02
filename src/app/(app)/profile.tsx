import { signOut } from 'firebase/auth';
import { label } from '@shared/schemas';
import { auth, useAuth } from '@/lib';
import { ProfileForm } from '@/profile';

export default function Profile() {
  const { user, profile, role } = useAuth();
  const status = profile?.adminStatus;
  return (
    <div className="narrow">
      <h1>Profile</h1>
      <p className="muted">
        Signed in as <b>{user?.email}</b>
        {role ? `. Trace access: ${label(role)}` : ''}.
      </p>
      {status === 'pending' ? <p className="warn">Admin access is waiting for approval. You can submit reports meanwhile.</p> : null}
      {status === 'rejected' ? <p className="warn">Admin access was not approved. Contact the Geodha team if this is a mistake.</p> : null}
      {status === 'approved' ? <p className="ok">Admin access approved: you can view and export field data.</p> : null}
      <ProfileForm />
      <p>
        <button className="big" style={{ width: '100%' }} onClick={() => signOut(auth)}>
          Sign out
        </button>
      </p>
    </div>
  );
}
