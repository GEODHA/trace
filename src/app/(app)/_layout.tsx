import { Link, Redirect, Slot, usePathname } from 'expo-router';
import type { Role } from '@shared/schemas';
import { useAuth } from '@/lib';
import { Icon, type IconName } from '@/ui';

type Access = { role: Role | null; canComplete: boolean };
const roles =
  (...allowed: Role[]) =>
  ({ role }: Access) =>
    !!role && allowed.includes(role);
/** Anyone signed in with a profile, with or without a Trace role. */
const everyone = () => true;
const NAV: [string, IconName, string, (a: Access) => boolean][] = [
  ['/report', 'report', 'Report', everyone],
  // Approved supervisors and admins, and super admins (see canComplete in lib.ts).
  ['/complete', 'complete', 'Complete', ({ canComplete }) => canComplete],
  ['/submissions', 'data', 'Field data', roles('viewer', 'super_admin')],
  ['/entry', 'truck', 'Daily entry', roles('supervisor', 'super_admin')],
  ['/households', 'home', 'Households', roles('supervisor', 'super_admin')],
  // Super admins only until the dashboard is built out; add 'viewer' back to show it to admins too.
  ['/dashboard', 'chart', 'Dashboard', roles('super_admin')],
  ['/setup', 'setup', 'Setup', roles('super_admin')],
  ['/profile', 'user', 'Profile', everyone],
];

/** Signed-in shell: a top bar of sections on wide screens, a tab bar docked at the bottom on phones. A page outside the caller's access redirects home. */
export default function AppLayout() {
  const { status, role, canComplete } = useAuth();
  const path = usePathname();
  const items = NAV.filter(([, , , allowed]) => allowed({ role, canComplete }));
  if (status === 'loading') return null;
  if (status !== 'ready' || !items.some(([href]) => path.startsWith(href))) return <Redirect href="/" />;
  // An open draft is a focused form page (src/gform.tsx), like a shared form link.
  if (/^\/report\/[^/]+/.test(path)) return <Slot />;

  return (
    <div className="page has-tabs">
      <header className="topbar">
        <div className="topbar-in">
          {/* No logo or title, to keep the app unbranded. On phones this becomes the tab bar docked at the bottom. */}
          <nav className="tabs" aria-label="Sections">
            {items.map(([href, icon, text]) => {
              const on = path.startsWith(href);
              return (
                <Link key={href} href={href} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
                  <Icon name={icon} />
                  <span className="tab-text">{text}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main>
        <Slot />
      </main>
    </div>
  );
}
