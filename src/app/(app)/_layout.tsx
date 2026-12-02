import { Link, Redirect, Slot, usePathname } from 'expo-router';
import type { Role } from '@shared/schemas';
import { useAuth } from '@/lib';

type Access = { role: Role | null; canComplete: boolean };
const roles =
  (...allowed: Role[]) =>
  ({ role }: Access) =>
    !!role && allowed.includes(role);
/** Anyone signed in with a profile, with or without a Trace role. */
const everyone = () => true;
const NAV: [string, string, string, (a: Access) => boolean][] = [
  ['/report', '📝', 'Report', everyone],
  // Approved supervisors and admins, and super admins (see canComplete in lib.ts).
  ['/complete', '✅', 'Complete', ({ canComplete }) => canComplete],
  ['/submissions', '📊', 'Field data', roles('viewer', 'super_admin')],
  ['/entry', '🚛', 'Daily entry', roles('supervisor', 'super_admin')],
  ['/households', '🏠', 'Households', roles('supervisor', 'super_admin')],
  ['/dashboard', '📈', 'Dashboard', roles('viewer', 'super_admin')],
  ['/setup', '⚙️', 'Setup', roles('super_admin')],
  ['/profile', '👤', 'Profile', everyone],
];

/** Signed-in shell: a top bar on wide screens, a bottom tab bar on phones. A page outside the caller's access redirects home. */
export default function AppLayout() {
  const { status, role, canComplete } = useAuth();
  const path = usePathname();
  const items = NAV.filter(([, , , allowed]) => allowed({ role, canComplete }));
  if (status === 'loading') return null;
  if (status !== 'ready' || !items.some(([href]) => path.startsWith(href))) return <Redirect href="/" />;

  return (
    <div className="page has-tabs">
      <nav className="tabs">
        <b className="tabs-brand">Geodha Trace</b>
        {items.map(([href, icon, text]) => (
          <Link key={href} href={href} className={path.startsWith(href) ? 'active' : ''}>
            <span aria-hidden="true" className="tab-icon">
              {icon}
            </span>
            <span className="tab-text">{text}</span>
          </Link>
        ))}
      </nav>
      <main>
        <Slot />
      </main>
    </div>
  );
}
