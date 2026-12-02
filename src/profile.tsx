import { useState } from 'react';
import { ORGANIZATIONS, PROFILE_ROLES, PROFILE_ROLE_LABELS, WARDS, type ProfileDoc } from '@shared/schemas';
import { call, checkAccess, toast, useAction, useAuth } from './lib';
import { Err } from './ui';

/** Name, ward, organization and role. Supervisors can report at once; admins wait for approval to see data. */
export function ProfileForm({ submitText = 'Save profile' }: { submitText?: string }) {
  const { user, profile, staff } = useAuth();
  const [v, setV] = useState({
    name: profile?.name ?? staff?.name ?? user?.displayName ?? '',
    ward: profile?.ward ?? '',
    organization: profile?.organization ?? '',
    role: profile?.role ?? '',
  });
  const { busy, error, run } = useAction();
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });

  return (
    <form
      className="card grid1"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          const { adminStatus } = await call<{ adminStatus: ProfileDoc['adminStatus'] }>('SaveProfile', v);
          toast(adminStatus === 'pending' ? 'Profile saved. Admin access is waiting for approval.' : 'Profile saved');
          await checkAccess();
        });
      }}
    >
      <label>
        Your name
        <input required minLength={2} maxLength={100} autoComplete="name" value={v.name} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label>
        Ward
        <select required value={v.ward} onChange={(e) => set({ ward: e.target.value })}>
          <option value="">Choose your ward</option>
          {WARDS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="options">
        <legend>Organization</legend>
        {ORGANIZATIONS.map((o) => (
          <label key={o} className="check">
            <input type="radio" name="organization" required checked={v.organization === o} onChange={() => set({ organization: o })} />
            {o}
          </label>
        ))}
      </fieldset>
      <fieldset className="options">
        <legend>Role</legend>
        {PROFILE_ROLES.map((r) => (
          <label key={r} className="check">
            <input type="radio" name="role" required checked={v.role === r} onChange={() => set({ role: r })} />
            {PROFILE_ROLE_LABELS[r]}
            <span className="muted">{r === 'admin' ? ' - can also view and export data, after approval' : ' - submits reports from the field'}</span>
          </label>
        ))}
      </fieldset>
      <Err>{error}</Err>
      <button className="primary big" disabled={busy}>
        {busy ? 'Saving…' : submitText}
      </button>
    </form>
  );
}
