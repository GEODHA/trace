import { Link, Redirect, Slot, usePathname } from 'expo-router';
import type { Role } from '@shared/schemas';
import { useAuth } from '@/lib';

/** null in the roles list: anyone signed in with a profile, with or without a Trace role. */
const EVERYONE: (Role | null)[] = [null, 'supervisor', 'viewer', 'super_admin'];
const NAV: [string, string, string, (Role | null)[]][] = [
  ['/report', '📝', 'Report', EVERYONE],
  ['/complete', '✅', 'Complete', EVERYONE],
  ['/submissions', '📊', 'Field data', ['viewer', 'super_admin']],
  ['/entry', '🚛', 'Daily entry', ['supervisor', 'super_admin']],
  ['/households', '🏠', 'Households', ['supervisor', 'super_admin']],
  ['/dashboard', '📈', 'Dashboard', ['viewer', 'super_admin']],
  ['/setup', '⚙️', 'Setup', ['super_admin']],
  ['/profile', '👤', 'Profile', EVERYONE],
];

/** Signed-in shell: a top bar on wide screens, a bottom tab bar on phones. A page outside the caller's role redirects home. */
export default function AppLayout() {
  const { status, role } = useAuth();
  const path = usePathname();
  const items = NAV.filter(([, , , roles]) => roles.includes(role));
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
