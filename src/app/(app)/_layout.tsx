import { Link, Redirect, Slot, usePathname } from 'expo-router';
import { signOut } from 'firebase/auth';
import { PROFILE_ROLE_LABELS, label, wardName, type Role } from '@shared/schemas';
import { auth, useAuth } from '@/lib';

/** null in the roles list: anyone signed in with a profile, with or without a Trace role. */
const NAV: [string, string, (Role | null)[]][] = [
  ['/report', 'Report', [null, 'supervisor', 'viewer', 'super_admin']],
  ['/submissions', 'Field data', ['viewer', 'super_admin']],
  ['/entry', 'Daily entry', ['supervisor', 'super_admin']],
  ['/households', 'Households', ['supervisor', 'super_admin']],
  ['/dashboard', 'Dashboard', ['viewer', 'super_admin']],
  ['/setup', 'Setup', ['super_admin']],
  ['/profile', 'Profile', [null, 'supervisor', 'viewer', 'super_admin']],
];

/** Signed-in shell; a page outside the caller's role redirects home. */
export default function AppLayout() {
  const { status, role, staff, profile } = useAuth();
  const path = usePathname();
  const items = NAV.filter(([, , roles]) => roles.includes(role));
  if (status === 'loading') return null;
  if (status !== 'ready' || !items.some(([href]) => path.startsWith(href))) return <Redirect href="/" />;

  return (
    <div className="page">
      <nav>
        <b>Geodha Trace</b>
        {items.map(([href, text]) => (
          <Link key={href} href={href} className={path.startsWith(href) ? 'active' : ''}>
            {text}
          </Link>
        ))}
        <span style={{ flex: 1 }} />
        <span className="muted">
          {[profile?.name ?? staff?.name, profile ? wardName(profile.ward) : null, role ? label(role) : profile && PROFILE_ROLE_LABELS[profile.role]].filter(Boolean).join(', ')}
        </span>
        <button onClick={() => signOut(auth)}>Sign out</button>
      </nav>
      <main>
        <Slot />
      </main>
    </div>
  );
}
