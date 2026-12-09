import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { NA, OTHER, PRIVATE, STREETS, formById, validateAnswers } from '@shared/forms';
import { WARDS, type ReportDoc, type WardId } from '@shared/schemas';
import { drafts } from '@/drafts';
import { fmtDate, load, toast, useAuth, useLoad } from '@/lib';
import { MAP_COLORS, MapView, Wait } from '@/ui';

const form = formById('commercial-generator')!;
const label = (id: string) => (form.fields.find((f) => f.id === id) as { label?: string } | undefined)?.label ?? id;
/** Short names for the "missing" chips. */
const SHORT: Record<string, string> = {
  shopPhoto: 'Photo',
  location: 'Location',
  street: 'Street',
  kind: 'Type',
  shopName: 'Name',
  businessType: 'Business',
  units: 'Flats',
  composting: 'Composting',
  wasteTypes: 'Waste types',
  quantityPerDay: 'Quantity',
  collectorType: 'Collector',
  vendorName: 'Vendor',
  vendorPhone: 'Vendor phone',
  ownerName: 'Owner',
  ownerPhone: 'Owner phone',
  collectionFrequency: 'Frequency',
  segregation: 'Segregation',
};

/** The private vendor's name as recorded, typed names included. */
const vendorOf = (r: ReportDoc) => String((r.answers.vendorName === OTHER ? r.answers.vendorName__other : r.answers.vendorName) ?? '');

/** The collector filter: GBA, any private vendor, one vendor ("vendor:{name}"), N.A., or not yet recorded. */
function matchesCollector(r: ReportDoc, value: string) {
  const type = r.answers.collectorType;
  if (!value) return true;
  if (value === 'none') return !type;
  if (value.startsWith('vendor:')) return type === PRIVATE && vendorOf(r) === value.slice(7);
  return type === value;
}

type Filters = { ward: WardId; onlyMissing: boolean; street: string; search: string; collector: string; showMap: boolean };

/** Filters kept for this browser tab, per person, so they survive opening an entry and coming back. Cleared when the tab closes. */
function useSavedFilters(uid: string, initial: Filters) {
  const key = `trace.complete.${uid}`;
  const [filters, setFilters] = useState<Filters>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Partial<Filters> | null;
      if (!saved) return initial;
      const merged = { ...initial, ...saved };
      // A ward that no longer exists falls back to the person's own.
      return WARDS.some((w) => w.id === merged.ward) ? merged : { ...merged, ward: initial.ward, street: '' };
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(filters));
    } catch {
      // Storage can be unavailable (e.g. private mode limits); the filters then last only while the page is open.
    }
  }, [key, filters]);
  const set =
    <K extends keyof Filters>(k: K) =>
    (v: Filters[K]) =>
      setFilters((f) => ({ ...f, [k]: v }));
  return [filters, set] as const;
}

/** Survey entries in a ward, with the ones missing answers first; tap one to complete it. */
export default function Complete() {
  const { user, profile } = useAuth();
  const [{ ward, onlyMissing, street, search, collector, showMap }, set] = useSavedFilters(user!.uid, {
    ward: profile?.ward ?? 'gba-131',
    onlyMissing: true,
    street: '',
    search: '',
    collector: '',
    showMap: false,
  });
  const setWard = set('ward');
  const setOnlyMissing = set('onlyMissing');
  const setStreet = set('street');
  const setSearch = set('search');
  const setCollector = set('collector');
  const setShowMap = set('showMap');
  const q = useLoad(() => Promise.all([load.commercial(ward), drafts.mine(user!.uid)]), [ward]);

  const rows = useMemo(() => {
    if (!q.data) return [];
    const order = STREETS[ward] ?? [];
    const rank = (s: string) => (order.includes(s) ? order.indexOf(s) : order.length);
    return q.data[0]
      .map((r) => ({ ...r, missing: validateAnswers(form, r.answers).missing, street: String(r.answers.street ?? '') }))
      .sort((a, b) => rank(a.street) - rank(b.street) || a.street.localeCompare(b.street) || (a.legacyId ?? a.id).localeCompare(b.legacyId ?? b.id));
  }, [q.data, ward]);

  if (!q.data) return <Wait error={q.error} />;
  const editing = new Set(q.data[1].map((d) => d.reportId).filter(Boolean));
  const incomplete = rows.filter((r) => r.missing.length);
  const streets = [...new Set(rows.map((r) => r.street || 'Street not recorded'))];
  const vendors = [...new Set(rows.filter((r) => r.answers.collectorType === PRIVATE).map(vendorOf).filter(Boolean))].sort();
  const needle = search.trim().toLowerCase();
  const shown = (onlyMissing ? incomplete : rows).filter(
    (r) =>
      (!street || (r.street || 'Street not recorded') === street) &&
      matchesCollector(r, collector) &&
      (!needle || `${r.title ?? ''} ${r.answers.landmark ?? ''} ${r.legacyId ?? ''}`.toLowerCase().includes(needle)),
  );

  const open = async (r: ReportDoc) => {
    try {
      const d = await drafts.forReport(user!.uid, r);
      router.push({ pathname: '/report/[id]', params: { id: d.id } });
    } catch (e) {
      toast((e as Error).message);
    }
  };

  return (
    <div className="narrow">
      <h1>Complete data</h1>
      <p className="muted">Shops and buildings surveyed earlier that are missing answers. Visit or call, then fill in what you learn.</p>

      <div className="filters">
        <select aria-label="Ward" value={ward} onChange={(e) => (setWard(e.target.value as WardId), setStreet(''))}>
          {WARDS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
        <div className="segmented" role="tablist">
          <button role="tab" aria-selected={onlyMissing} className={onlyMissing ? 'on' : ''} onClick={() => setOnlyMissing(true)}>
            Missing ({incomplete.length})
          </button>
          <button role="tab" aria-selected={!onlyMissing} className={!onlyMissing ? 'on' : ''} onClick={() => setOnlyMissing(false)}>
            All ({rows.length})
          </button>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <select aria-label="Street" value={street} onChange={(e) => setStreet(e.target.value)} style={{ flex: 1 }}>
            <option value="">All streets</option>
            {streets.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input type="search" aria-label="Search" placeholder="Search name" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        </div>
        <select aria-label="Collector" value={collector} onChange={(e) => setCollector(e.target.value)}>
          <option value="">All collectors</option>
          <option value="GBA">GBA</option>
          <option value={PRIVATE}>Private vendor (any)</option>
          {vendors.map((v) => (
            <option key={v} value={`vendor:${v}`}>
              Private vendor: {v}
            </option>
          ))}
          <option value={NA}>N.A.</option>
          <option value="none">Collector not recorded</option>
        </select>
      </div>

      <details className="map-toggle" open={showMap} onToggle={(e) => setShowMap(e.currentTarget.open)}>
        <summary>Show on the ward map</summary>
        {/* Leaflet needs a visible container, so the map mounts only once this is opened. */}
        {showMap ? (
          <MapView
            focus={ward}
            pickLabel="Complete this entry"
            onPick={(id) => {
              const r = shown.find((x) => x.id === id);
              if (r) void open(r);
            }}
            points={shown
              .filter((r) => r.location)
              .map((r) => ({
                ...r.location!,
                id: r.id,
                color: r.missing.length ? MAP_COLORS.locked : MAP_COLORS.available,
                popup: [r.title ?? 'No name', r.street || 'Street not recorded', r.missing.length ? `${r.missing.length} answers missing` : 'Complete'].join('\n'),
              }))}
          />
        ) : null}
        <p className="muted small">
          <span className="dot" style={{ background: MAP_COLORS.locked }} />
          Missing answers <span className="dot" style={{ background: MAP_COLORS.available, marginLeft: 12 }} />
          Complete. Tap a point to open that entry. Entries without a location are not shown.
        </p>
      </details>

      {!rows.length ? (
        <p className="muted">No survey entries for this ward yet.</p>
      ) : !shown.length ? (
        <p className="ok">{onlyMissing && !street && !needle ? 'Every entry in this ward is complete.' : 'Nothing matches.'}</p>
      ) : (
        <ul className="cards">
          {shown.map((r) => (
            <li key={r.id}>
              <button className="entry" onClick={() => void open(r)}>
                <span className="entry-top">
                  <b>{r.title ?? 'No name'}</b>
                  {Array.isArray(r.answers.wasteTypes) && r.answers.wasteTypes.includes('Wet / organic') ? <span className="chip wet-chip">Wet</span> : null}
                  {editing.has(r.id) ? <span className="chip">Draft</span> : null}
                </span>
                <span className="muted small">
                  {[r.street || 'Street not recorded', r.answers.landmark, r.legacyId, `${r.submittedByName}, ${fmtDate(r.date)}`].filter(Boolean).join(' · ')}
                </span>
                {r.missing.length ? (
                  <span className="chips" title={r.missing.map(label).join(', ')}>
                    {r.missing.slice(0, 4).map((m) => (
                      <span key={m} className="chip warn-chip">
                        {SHORT[m] ?? label(m)}
                      </span>
                    ))}
                    {r.missing.length > 4 ? <span className="chip warn-chip">+{r.missing.length - 4}</span> : null}
                  </span>
                ) : (
                  <span className="ok small">Complete</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
