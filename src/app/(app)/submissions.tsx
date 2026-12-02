import { getDownloadURL, ref } from 'firebase/storage';
import { useState } from 'react';
import { FORMS, answerText, formById, missingLabels, type PhotoAnswer } from '@shared/forms';
import { ORGANIZATIONS, PROFILE_ROLE_LABELS, WARDS, addDays, istDateString, wardName, type ReportDoc } from '@shared/schemas';
import { downloadCsv, fmtDate, load, mapLink, storage, toast, useAction, useLoad } from '@/lib';
import { MAP_COLORS, MapView, Photo, Wait, type MapPoint } from '@/ui';

const when = (r: ReportDoc) =>
  r.submittedAt ? new Date(r.submittedAt.seconds * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '';

export default function Submissions() {
  const today = istDateString();
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [formId, setFormId] = useState('');
  const [ward, setWard] = useState('');
  const [org, setOrg] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const q = useLoad(() => load.reports(from, to), [from, to]);
  const exporting = useAction();

  if (!q.data) return <Wait error={q.error} />;
  const rows = q.data.filter((r) => (!formId || r.formId === formId) && (!ward || r.ward === ward) && (!org || r.organization === org));
  const points: MapPoint[] = rows
    .filter((r) => r.location)
    .map((r) => ({ ...r.location!, color: MAP_COLORS.blackspot, popup: [r.formTitle, wardName(r.ward), `${r.submittedByName}, ${when(r)}`].join('\n') }));

  const exportCsv = (id: string) =>
    exporting.run(async () => {
      const form = formById(id)!;
      const list = rows.filter((r) => r.formId === id);
      if (!list.length) return toast(`No ${form.title} reports in this selection.`);
      const fields = form.fields.filter((f) => f.type !== 'section');
      const photoFields = fields.filter((f) => f.type === 'photo');
      const urls = new Map<string, string>();
      await Promise.all(list.flatMap((r) => r.photoPaths.map(async (p) => urls.set(p, await getDownloadURL(ref(storage, p)).catch(() => p)))));
      downloadCsv(
        `${form.id}_${from}_${to}.csv`,
        ['Submitted at', 'Report id', 'Ward', 'Organization', 'Role', 'Name', 'Email', 'Latitude', 'Longitude', ...fields.map((f) => f.label), ...photoFields.map((f) => `${f.label} links`), 'Missing count', 'Missing', 'Old form ID', 'Location note', 'Import notes', 'Last updated by'],
        list.map((r) => [
          when(r),
          r.id,
          wardName(r.ward),
          r.organization,
          PROFILE_ROLE_LABELS[r.profileRole] ?? r.profileRole,
          r.submittedByName,
          r.submittedByEmail,
          r.location?.lat,
          r.location?.lng,
          ...fields.map((f) => answerText(f, r.answers)),
          ...photoFields.map((f) => ((r.answers[f.id] as PhotoAnswer[] | undefined) ?? []).map((p) => (p.path ? urls.get(p.path) : p.url)).join(' ')),
          (r.missing ?? []).length,
          missingLabels(form, r.missing ?? []).join('; '),
          r.legacyId ?? '',
          r.locationNote ?? '',
          r.importNotes ?? '',
          r.updatedByName ?? '',
        ]),
      );
    });

  return (
    <>
      <h1>Field data</h1>
      <section className="row filters-bar">
        <label>
          From
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
        <label>
          Form
          <select value={formId} onChange={(e) => setFormId(e.target.value)}>
            <option value="">All forms</option>
            {FORMS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ward
          <select value={ward} onChange={(e) => setWard(e.target.value)}>
            <option value="">All wards</option>
            {WARDS.map((w) => (
              <option key={w.id} value={w.id}>
                {wardName(w.id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Organization
          <select value={org} onChange={(e) => setOrg(e.target.value)}>
            <option value="">All</option>
            {ORGANIZATIONS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      </section>

      <section>
        <h2>Reports by ward</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Ward</th>
                {FORMS.map((f) => (
                  <th key={f.id}>{f.title}</th>
                ))}
                <th>People reporting</th>
              </tr>
            </thead>
            <tbody>
              {WARDS.map((w) => {
                const inWard = rows.filter((r) => r.ward === w.id);
                return (
                  <tr key={w.id}>
                    <td>{wardName(w.id)}</td>
                    {FORMS.map((f) => (
                      <td key={f.id}>{inWard.filter((r) => r.formId === f.id).length}</td>
                    ))}
                    <td>{new Set(inWard.map((r) => r.submittedBy)).size}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                {FORMS.map((f) => (
                  <td key={f.id}>{rows.filter((r) => r.formId === f.id).length}</td>
                ))}
                <td>{new Set(rows.map((r) => r.submittedBy)).size}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          {FORMS.map((f) => (
            <button key={f.id} disabled={exporting.busy} onClick={() => void exportCsv(f.id)}>
              Export {f.title} CSV
            </button>
          ))}
        </div>
        {exporting.error ? <p className="error">{exporting.error}</p> : null}
      </section>

      <section>
        <h2>Map</h2>
        <MapView points={points} focus={ward} />
      </section>

      <section>
        <h2>Reports ({rows.length})</h2>
        {!rows.length ? (
          <p className="muted">No reports for this selection.</p>
        ) : (
          <ul className="list">
            {rows.map((r) => {
              const form = formById(r.formId);
              return (
                <li key={r.id}>
                  <a href="#" onClick={(e) => (e.preventDefault(), setOpen(open === r.id ? null : r.id))}>
                    <b>{r.title ?? r.formTitle}</b>
                  </a>{' '}
                  {r.missing?.length ? <span className="chip warn-chip">{r.missing.length} missing</span> : null}{' '}
                  <span className="muted">
                    {[wardName(r.ward), r.submittedByName, r.organization, when(r) || fmtDate(r.date)].filter(Boolean).join(', ')}
                  </span>
                  {open === r.id ? (
                    <div className="grid1" style={{ marginTop: 8 }}>
                      {form?.fields
                        .filter((f) => f.type !== 'section' && r.answers[f.id] != null)
                        .map((f) =>
                          f.type === 'photo' ? (
                            <div key={f.id}>
                              <div className="muted">{f.label}</div>
                              <div className="thumbs">
                                {(r.answers[f.id] as PhotoAnswer[]).map((p) => (
                                  <figure key={p.path ?? p.url} className="thumb">
                                    {p.path ? (
                                      <Photo path={p.path} />
                                    ) : (
                                      <a className="thumb-link" href={p.url} target="_blank" rel="noopener noreferrer">
                                        Old photo ↗
                                      </a>
                                    )}
                                    <figcaption className="muted">
                                      <a href={mapLink(p)} target="_blank" rel="noopener noreferrer">
                                        Map
                                      </a>
                                      {p.accuracyM != null ? `, ±${p.accuracyM} m` : ''}
                                    </figcaption>
                                  </figure>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div key={f.id}>
                              <div className="muted">{f.label}</div>
                              {answerText(f, r.answers)}
                            </div>
                          ),
                        )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
