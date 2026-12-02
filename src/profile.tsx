import { useState } from 'react';
import { ORGANIZATIONS, PROFILE_ROLES, PROFILE_ROLE_LABELS, WARDS, type ProfileDoc, type ProfileRole } from '@shared/schemas';
import { call, checkAccess, toast, useAction, useAuth } from './lib';
import { Err } from './ui';

const ROLE_HINTS: Record<ProfileRole, string> = {
  supervisor: ' - submits reports, and completes survey entries after approval',
  link_worker: ' - submits reports from the field',
  admin: ' - can also view and export data, after approval',
};

/**
 * Where the person's access requests stand. Supervisors complete survey entries, and admins see
 * the data, once a super admin approves; everyone can submit reports meanwhile.
 * `pendingOnly` shows just the requests still waiting.
 */
export function AccessNotes({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const { profile, role } = useAuth();
  if (!profile || role === 'super_admin') return null;
  const notes: [string, string][] = [];
  const sup = profile.supervisorStatus;
  const adm = profile.adminStatus;
  if (sup === 'pending') notes.push(['warn', 'Supervisor access is waiting for approval. Once approved, the Complete tab lets you fill in missing survey answers. You can submit reports meanwhile.']);
  if (adm === 'pending') notes.push(['warn', 'Admin access is waiting for approval. You can submit reports meanwhile.']);
  if (!pendingOnly) {
    if (sup === 'rejected') notes.push(['warn', 'Supervisor access was not approved. Contact the Geodha team if this is a mistake.']);
    if (adm === 'rejected') notes.push(['warn', 'Admin access was not approved. Contact the Geodha team if this is a mistake.']);
    if (sup === 'approved' && adm !== 'approved') notes.push(['ok', 'Supervisor access approved: you can complete survey entries in the Complete tab.']);
    if (adm === 'approved') notes.push(['ok', 'Admin access approved: you can view and export field data, and complete survey entries.']);
  }
  return (
    <>
      {notes.map(([cls, text]) => (
        <p key={text} className={cls}>
          {text}
        </p>
      ))}
    </>
  );
}

/** Name, ward, organization and role. Anyone can report at once; supervisors and admins wait for approval for more. */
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
          const res = await call<Pick<ProfileDoc, 'adminStatus' | 'supervisorStatus'>>('SaveProfile', v);
          const waiting = res.adminStatus === 'pending' ? 'Admin' : res.supervisorStatus === 'pending' ? 'Supervisor' : '';
          toast(waiting ? `Profile saved. ${waiting} access is waiting for approval.` : 'Profile saved');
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
            <span className="muted">{ROLE_HINTS[r]}</span>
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
