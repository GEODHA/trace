import { Link } from 'expo-router';
import { formById, formsFor, validateAnswers } from '@shared/forms';
import { wardName } from '@shared/schemas';
import { drafts } from '@/drafts';
import { fmtDate, load, useAuth, useLoad } from '@/lib';
import { AccessNotes } from '@/profile';
import { Icon, Wait } from '@/ui';

const commercial = formById('commercial-generator')!;

export default function ReportHome() {
  const { user, profile, canComplete, role } = useAuth();
  const mine = useLoad(() => drafts.mine(user!.uid), [user?.uid]);
  const sent = useLoad(load.myReports, []);
  const todo = useLoad(
    // Shared entries are readable only with Complete access; others just see their own reports.
    () =>
      profile && canComplete
        ? load.commercial(profile.ward).then((all) => all.filter((r) => validateAnswers(commercial, r.answers).missing.length).length)
        : Promise.resolve(0),
    [profile?.ward, canComplete],
  );

  return (
    <>
      <h1>Report</h1>
      <AccessNotes pendingOnly />
      {!profile ? (
        <p className="warn">
          <Link href="/profile">Set up your profile</Link> to submit reports.
        </p>
      ) : null}

      {todo.data ? (
        <Link href="/complete" className="banner-link">
          <b>{todo.data} survey entries in your ward are missing answers</b>
          <span className="muted">Tap to complete them →</span>
        </Link>
      ) : null}

      <ul className="link-list">
        {formsFor(role).map((f) => (
          <li key={f.id}>
            {/* The same focused page as the shared link; it reopens an unfinished draft. */}
            <Link href={`/f/${f.slug}`}>
              <span className="link-list-icon">
                <Icon name={f.id === 'building-owner' ? 'home' : 'report'} />
              </span>
              <span>
                <b>{f.title}</b>
                <span className="muted small">{f.description}</span>
              </span>
              <Icon name="arrow" size={18} />
            </Link>
          </li>
        ))}
      </ul>

      <section>
        <h2>Drafts on this phone</h2>
        {!mine.data ? (
          <Wait error={mine.error} />
        ) : !mine.data.length ? (
          <p className="muted">None. Reports you start are saved here automatically until you submit them.</p>
        ) : (
          <ul className="list">
            {mine.data.map((d) => (
              <li key={d.id}>
                <Link href={{ pathname: '/report/[id]', params: { id: d.id } }}>
                  <b>{d.reportId ? `Update: ${d.title ?? 'entry'}` : (formById(d.formId)?.title ?? d.formId)}</b>
                </Link>{' '}
                <span className="muted">
                  {wardName(d.ward)}, last edited {new Date(d.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
                {d.lastError ? <div className="warn">Not submitted yet: {d.lastError}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Submitted by you</h2>
        {!sent.data ? (
          <Wait error={sent.error} />
        ) : !sent.data.length ? (
          <p className="muted">Nothing submitted yet.</p>
        ) : (
          <ul className="list">
            {sent.data.map((r) => (
              <li key={r.id}>
                <b>{r.formTitle}</b> <span className="muted">{[wardName(r.ward), fmtDate(r.date), r.photoPaths.length && `${r.photoPaths.length} photo(s)`].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
