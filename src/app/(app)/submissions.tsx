import { getDownloadURL, ref } from 'firebase/storage';
import { useState } from 'react';
import { answerText, formsFor, formById, missingLabels, type PhotoAnswer } from '@shared/forms';
import { ORGANIZATIONS, PROFILE_ROLE_LABELS, WARDS, addDays, istDateString, wardName, type HouseDoc, type ReportDoc } from '@shared/schemas';
import { downloadCsv, fmtDate, load, mapLink, storage, toast, useAction, useAuth, useLoad } from '@/lib';
import { FORM_COLORS, MAP_COLORS, MapView, Photo, Wait, type MapPoint } from '@/ui';

const when = (r: ReportDoc) =>
  r.submittedAt ? new Date(r.submittedAt.seconds * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '';

export default function Submissions() {
  const today = istDateString();
  // The past 30 days, today included.
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [formId, setFormId] = useState('');
  const [ward, setWard] = useState('');
  const [org, setOrg] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // The report whose pin was clicked, previewed under the map.
  const [picked, setPicked] = useState<string | null>(null);
  const q = useLoad(() => load.reports(from, to), [from, to]);
  const exporting = useAction();
  const role = useAuth((s) => s.role);
  // Forms only super admins use for now (superAdminOnly) are left out for everyone else.
  const FORMS = formsFor(role);
  const houses = useLoad(() => (role === 'super_admin' ? load.houses() : Promise.resolve([])), [role]);

  if (!q.data) return <Wait error={q.error} />;
  const rows = q.data.filter((r) => FORMS.some((f) => f.id === r.formId) && (!formId || r.formId === formId) && (!ward || r.ward === ward) && (!org || r.organization === org));
  const points: MapPoint[] = rows
    .filter((r) => r.location)
    .map((r) => ({
      ...r.location!,
      id: r.id,
      color: FORM_COLORS[r.formId] ?? MAP_COLORS.vacant,
      popup: [r.title ?? r.formTitle, wardName(r.ward), `${r.submittedByName}, ${when(r)}`].join('\n'),
    }));
  const pickedReport = picked ? rows.find((r) => r.id === picked) : undefined;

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

      <Houses list={(houses.data ?? []).filter((h) => !ward || h.ward === ward)} error={houses.error} />

      <section>
        <h2>Map</h2>
        <div className="map-legend" aria-label="Pin colours">
          {FORMS.map((f) => (
            <span key={f.id}>
              <span className="dot" style={{ background: FORM_COLORS[f.id] ?? MAP_COLORS.vacant }} />
              {f.title}
            </span>
          ))}
        </div>
        <MapView points={points} focus={ward} onSelect={setPicked} />
        {pickedReport ? (
          <div className="card map-preview">
            <div className="row map-preview-head">
              <span>
                <b>{pickedReport.title ?? pickedReport.formTitle}</b>{' '}
                {pickedReport.missing?.length ? <span className="chip warn-chip">{pickedReport.missing.length} missing</span> : null}
                <br />
                <span className="muted">
                  {[pickedReport.formTitle, wardName(pickedReport.ward), pickedReport.submittedByName, pickedReport.organization, when(pickedReport) || fmtDate(pickedReport.date)]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </span>
              <button className="link" onClick={() => setPicked(null)}>
                Close
              </button>
            </div>
            <ReportDetails r={pickedReport} />
          </div>
        ) : points.length ? (
          <p className="muted small">Click a pin to see that report here.</p>
        ) : null}
      </section>

      <section>
        <h2>Reports ({rows.length})</h2>
        {!rows.length ? (
          <p className="muted">No reports for this selection.</p>
        ) : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id}>
                <a href="#" onClick={(e) => (e.preventDefault(), setOpen(open === r.id ? null : r.id))}>
                  <b>{r.title ?? r.formTitle}</b>
                </a>{' '}
                {r.missing?.length ? <span className="chip warn-chip">{r.missing.length} missing</span> : null}{' '}
                <span className="muted">
                  {[wardName(r.ward), r.submittedByName, r.organization, when(r) || fmtDate(r.date)].filter(Boolean).join(', ')}
                </span>
                {open === r.id ? <ReportDetails r={r} /> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** Houses from the Mixed Waste Report, repeat mixers first, with their awareness and penalty counts. */
function Houses({ list, error }: { list: HouseDoc[]; error?: unknown }) {
  const [all, setAll] = useState(false);
  if (error) return <Wait error={error} />;
  if (!list.length) return null;
  const rows = [...list].sort((a, b) => b.mixedCount - a.mixedCount || b.visits - a.visits || a.label.localeCompare(b.label));
  const repeat = rows.filter((h) => h.mixedCount >= 2).length;
  const exportCsv = () =>
    downloadCsv(
      `houses_${istDateString()}.csv`,
      ['House id', 'Name', 'Ward', 'Building type', 'Families / flats', 'BBMP code', 'Address', 'Owner', 'Owner mobile', 'Resident', 'Resident mobile', 'Latitude', 'Longitude', 'Visits', 'Mixed', 'Segregated', 'Awareness done', 'Penalties', 'Penalty total (₹)', 'Last visit', 'Last waste', 'Last reported by', 'Registered from'],
      rows.map((h) => [
        h.id,
        h.label,
        wardName(h.ward),
        h.buildingType,
        h.families,
        h.bbmpCode,
        h.address,
        h.ownerName,
        h.ownerMobile,
        h.citizenName,
        h.citizenMobile,
        h.location?.lat,
        h.location?.lng,
        h.visits,
        h.mixedCount,
        h.segregatedCount,
        h.awarenessCount,
        h.penaltyCount,
        h.penaltyTotal,
        h.lastVisit?.date,
        h.lastVisit?.waste,
        h.lastVisit?.byName,
        h.source === 'building-owner' ? 'Survey of Building Owners' : 'Mixed Waste Report',
      ]),
    );
  return (
    <section>
      <h2>Houses ({rows.length})</h2>
      <p className="muted">
        All time, from the Mixed Waste Report. {repeat ? `${repeat} house${repeat === 1 ? ' has' : 's have'} given mixed waste more than once.` : ''}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>House</th>
              <th>Ward</th>
              <th>Building</th>
              <th>Visits</th>
              <th>Mixed</th>
              <th>Awareness</th>
              <th>Penalties</th>
              <th>Last visit</th>
            </tr>
          </thead>
          <tbody>
            {(all ? rows : rows.slice(0, 25)).map((h) => (
              <tr key={h.id}>
                <td>
                  {h.location ? (
                    <a href={mapLink(h.location)} target="_blank" rel="noopener noreferrer">
                      {h.label}
                    </a>
                  ) : (
                    h.label
                  )}
                </td>
                <td>{wardName(h.ward)}</td>
                <td>{[h.buildingType, h.families && `${h.families} families`].filter(Boolean).join(', ')}</td>
                <td>{h.visits}</td>
                <td className={h.mixedCount >= 2 ? 'warn' : ''}>{h.mixedCount}</td>
                <td>{h.awarenessCount}</td>
                <td>{h.penaltyCount ? `${h.penaltyCount}${h.penaltyTotal ? ` (₹${h.penaltyTotal.toLocaleString('en-IN')})` : ''}` : 0}</td>
                <td>{h.lastVisit ? `${fmtDate(h.lastVisit.date)}, ${h.lastVisit.waste === 'Mixed waste' ? 'mixed' : 'segregated'}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        {rows.length > 25 && !all ? <button onClick={() => setAll(true)}>Show all {rows.length}</button> : null}
        <button onClick={exportCsv}>Export houses CSV</button>
      </div>
    </section>
  );
}

/** A report's answers and photos, as shown when it is opened from the list or its pin on the map. */
function ReportDetails({ r }: { r: ReportDoc }) {
  const form = formById(r.formId);
  return (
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
  );
}
