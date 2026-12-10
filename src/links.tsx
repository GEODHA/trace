// Setup > Links: the printed short links (shortlinks/config.ts) and how often each was opened.
import { SHORT_LINKS } from '../shortlinks/config';
import { auth, fmtDate, useLoad } from './lib';
import { Wait } from './ui';

interface LinkCounts {
  total: number;
  byDay: Record<string, number>;
  bySource: Record<string, number>;
  last: string | null;
  capped: boolean;
}

async function loadCounts(): Promise<{ configured: boolean; links: Record<string, LinkCounts> }> {
  const res = await fetch('/api/scans', { headers: { authorization: `Bearer ${await auth.currentUser?.getIdToken()}` } });
  if (!res.ok) throw new Error(res.status === 404 ? 'Counts are only available on the live site.' : `Could not load the counts (${res.status}).`);
  return res.json();
}

export function ShortLinks() {
  const q = useLoad(loadCounts, []);
  return (
    <section>
      <h2>Short links</h2>
      <p className="muted">
        Links for printed QR codes. They redirect to the address shown; change it in <code>shortlinks/config.ts</code>. Visits are counted with the time only,
        nothing about the person. Add <code>?src=name</code> to a printed code (for example <code>?src=hsr-gate</code>) to count each banner separately.
      </p>
      {q.error ? <Wait error={q.error} /> : null}
      {q.data && !q.data.configured ? <p className="warn">Counting is off: add a KV namespace binding named SCANS to the Cloudflare Pages project.</p> : null}
      <ul className="list">
        {Object.entries(SHORT_LINKS).map(([name, link]) => {
          const c = q.data?.links[name];
          const days = c ? Object.entries(c.byDay).sort(([a], [b]) => b.localeCompare(a)).slice(0, 14) : [];
          const sources = c ? Object.entries(c.bySource).filter(([s]) => s !== 'none') : [];
          return (
            <li key={name}>
              <b>
                {window.location.host}/{name}
              </b>{' '}
              <span className="muted">→ {link.to}</span>
              <br />
              {!link.count ? (
                <span className="muted small">Not counted.</span>
              ) : !q.data ? (
                q.error ? null : <span className="muted small">Loading…</span>
              ) : c ? (
                <span className="small">
                  <b>
                    {c.total.toLocaleString('en-IN')}
                    {c.capped ? '+' : ''}
                  </b>{' '}
                  visit{c.total === 1 ? '' : 's'}
                  {c.last ? `, last ${new Date(c.last).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}` : ''}
                  {days.length ? (
                    <>
                      <br />
                      {days.map(([d, n]) => `${fmtDate(d)}: ${n}`).join(' · ')}
                    </>
                  ) : null}
                  {sources.length ? (
                    <>
                      <br />
                      By code: {sources.map(([s, n]) => `${s} ${n}`).join(' · ')}
                    </>
                  ) : null}
                </span>
              ) : (
                <span className="muted small">No visits yet.</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
