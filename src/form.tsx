// Renders a form definition. The same component fills a draft and shows the signed-out preview.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  HOUSE_NEAR_M,
  MIXED,
  NEW_HOUSE,
  OTHER,
  OTHER_STREET,
  STREETS,
  isRequired,
  isVisible,
  type Answers,
  type Field,
  type FormDef,
  type GeoFix,
  type HouseAnswer,
  type LocationAnswer,
  type PhotoAnswer,
} from '@shared/forms';
import type { HouseSummary } from '@shared/schemas';
import { Camera } from './camera';
import { isDraftPhoto, type DraftPhoto } from './drafts';
import { call, errorMessage, fmtDate, getFix, mapLink, reverseGeocode } from './lib';
import { Icon, MapPicker, Photo } from './ui';

/** A photo already saved on a report: in the trace bucket, or a Google Drive link from the old form. */
function SavedThumb({ photo, onRemove }: { photo: PhotoAnswer; onRemove?: () => void }) {
  return (
    <figure className="thumb">
      {photo.path ? (
        <Photo path={photo.path} />
      ) : (
        <a className="thumb-link" href={photo.url} target="_blank" rel="noopener noreferrer">
          Old photo ↗
        </a>
      )}
      <figcaption className="muted">{new Date(photo.capturedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</figcaption>
      {onRemove ? (
        <button type="button" className="thumb-x" aria-label="Remove photo" onClick={() => window.confirm('Remove this photo?') && onRemove()}>
          ×
        </button>
      ) : null}
    </figure>
  );
}

function Thumb({ photo, onRemove }: { photo: DraftPhoto; onRemove?: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([photo.bytes], { type: 'image/jpeg' }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo.bytes]);
  return (
    <figure className="thumb">
      {url ? <img src={url} alt="Captured" /> : null}
      <figcaption className="muted">
        {new Date(photo.capturedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
        {photo.accuracyM != null ? `, ±${photo.accuracyM} m` : ''}
      </figcaption>
      {onRemove ? (
        <button type="button" className="thumb-x" aria-label="Remove photo" onClick={() => window.confirm('Remove this photo?') && onRemove()}>
          ×
        </button>
      ) : null}
    </figure>
  );
}

type AnyPhoto = DraftPhoto | PhotoAnswer;
const photoKey = (p: AnyPhoto) => (isDraftPhoto(p) ? p.key : (p.path ?? p.url ?? ''));

function PhotoField({ field, value, set, disabled }: { field: Extract<Field, { type: 'photo' }>; value: unknown; set: (v: AnyPhoto[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const photos = (Array.isArray(value) ? value : []) as AnyPhoto[];
  const max = field.max ?? 10;
  const remove = (p: AnyPhoto) => (disabled ? undefined : () => set(photos.filter((x) => photoKey(x) !== photoKey(p))));
  return (
    <>
      {photos.length ? (
        <div className="thumbs">
          {photos.map((p) => (isDraftPhoto(p) ? <Thumb key={p.key} photo={p} onRemove={remove(p)} /> : <SavedThumb key={photoKey(p)} photo={p} onRemove={remove(p)} />))}
        </div>
      ) : null}
      {photos.length < max ? (
        <button type="button" className="camera-btn" disabled={disabled} onClick={() => setOpen(true)}>
          <Icon name="camera" /> {photos.length ? 'Take another photo' : 'Take photo'}
        </button>
      ) : null}
      {open ? (
        <Camera
          onClose={() => setOpen(false)}
          onPhoto={(p) => {
            set([...photos, p]);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * The report's location. Taken once from the phone when a new report opens, or, for a field with
 * `fromPhoto`, from the first photo's stamp. It can be replaced with the phone's location or, with
 * `map`, a pin placed on the map.
 */
function LocationField({
  value,
  set,
  disabled,
  auto,
  photoFix,
  fromPhoto,
  map,
}: {
  value: unknown;
  set: (v: LocationAnswer) => void;
  disabled?: boolean;
  auto?: boolean;
  photoFix?: GeoFix;
  fromPhoto?: boolean;
  map?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const fix = value as LocationAnswer | undefined;
  const locate = async () => {
    setBusy(true);
    setError('');
    try {
      set({ ...(await getFix()), source: 'device' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Capture once when a new report opens, so the supervisor does not have to remember to. A form
  // that takes the location from its photo waits for the photo instead.
  const tried = useRef(false);
  useEffect(() => {
    if (auto && !fromPhoto && !disabled && !fix && !tried.current) {
      tried.current = true;
      void locate();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (fromPhoto && photoFix && !fix && !disabled) set({ lat: photoFix.lat, lng: photoFix.lng, accuracyM: photoFix.accuracyM, source: 'photo' });
  }, [photoFix?.lat, photoFix?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = fix?.source === 'photo' ? 'From the photo' : fix?.source === 'map' ? 'Pinned on the map' : fix?.source === 'device' ? 'From your location' : 'Captured';
  return (
    <>
      <p className={fix ? 'ok' : error ? 'error' : 'muted'} style={{ margin: 0 }}>
        {fix ? (
          <>
            {from}
            {fix.accuracyM != null ? `, ±${fix.accuracyM} m` : ''}.{' '}
            <a href={mapLink(fix)} target="_blank" rel="noopener noreferrer">
              Check on map
            </a>
          </>
        ) : (
          error ||
          (fromPhoto ? 'Take the photo above and its location is used.' : auto ? 'Not captured yet.' : 'Capture it only when you are standing at the place.')
        )}
      </p>
      <div className="loc-actions">
        {fromPhoto && photoFix && fix?.source !== 'photo' ? (
          <button type="button" disabled={disabled} onClick={() => set({ lat: photoFix.lat, lng: photoFix.lng, accuracyM: photoFix.accuracyM, source: 'photo' })}>
            📷 Photo location
          </button>
        ) : null}
        <button type="button" disabled={disabled || busy} onClick={() => void locate()}>
          {busy ? 'Locating…' : fix ? '📡 Use my location' : '📡 Capture my location'}
        </button>
        {map ? (
          <button type="button" disabled={disabled} onClick={() => setPicking(true)}>
            🗺️ Pick on map
          </button>
        ) : null}
      </div>
      {picking ? (
        <MapPicker
          start={fix}
          mark={photoFix}
          onClose={() => setPicking(false)}
          onPick={(p) => {
            set({ ...p, source: 'map' });
            setPicking(false);
          }}
        />
      ) : null}
    </>
  );
}

/** A text answer filled with the street address of a location when it is still blank; it can be corrected. */
function GeocodedText({ value, fix, set, children }: { value: string; fix?: GeoFix; set: (v: string) => void; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const current = useRef(value);
  current.current = value;
  const fill = async () => {
    if (!fix) return;
    setBusy(true);
    const address = await reverseGeocode(fix.lat, fix.lng);
    setBusy(false);
    if (address && !current.current.trim()) set(address);
  };
  useEffect(() => {
    if (fix && !value.trim()) void fill();
  }, [fix?.lat, fix?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {children}
      {busy ? <small className="muted">Looking up the address…</small> : null}
    </>
  );
}

/** The ward's streets as a list, with "Other street" to type one; a text box when the ward has no list. */
function StreetField({ value, ward, set, disabled }: { value: string; ward?: string; set: (v: string) => void; disabled?: boolean }) {
  const streets = (ward && STREETS[ward]) || [];
  const [typing, setTyping] = useState(!!value && !streets.includes(value));
  if (!streets.length) return <input disabled={disabled} placeholder="Street or area" value={value} onChange={(e) => set(e.target.value)} />;
  return (
    <>
      <select
        disabled={disabled}
        value={typing ? OTHER_STREET : value}
        onChange={(e) => {
          const other = e.target.value === OTHER_STREET;
          setTyping(other);
          set(other ? '' : e.target.value);
        }}
      >
        <option value="">Choose the street</option>
        {[...streets, OTHER_STREET].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      {typing ? <input disabled={disabled} placeholder="Type the street name" value={value} onChange={(e) => set(e.target.value)} /> : null}
    </>
  );
}

/** One line of a house's history, e.g. "4 visits · mixed 3× · awareness 2× · penalty 1×". */
export function houseHistory(h: Pick<HouseSummary, 'visits' | 'mixedCount' | 'awarenessCount' | 'penaltyCount' | 'lastVisit'>) {
  if (!h.visits) return 'No reports yet';
  const last = h.lastVisit ? ` · last ${fmtDate(h.lastVisit.date)}: ${h.lastVisit.waste === MIXED ? 'mixed' : 'segregated'}` : '';
  return `${h.visits} visit${h.visits === 1 ? '' : 's'} · mixed ${h.mixedCount}× · awareness ${h.awarenessCount}× · penalty ${h.penaltyCount}×${last}`;
}

/**
 * Picks a registered house within HOUSE_NEAR_M of the report's location, or "New house". Looks
 * houses up through the server, which leaves out phone numbers; offline, a new house can still be added.
 */
function HouseField({ value, fix, ward, set, disabled }: { value: unknown; fix?: GeoFix; ward?: string; set: (v: HouseAnswer) => void; disabled?: boolean }) {
  const picked = value as HouseAnswer | undefined;
  const [state, setState] = useState<{ houses?: HouseSummary[]; error?: string; busy?: boolean }>({});
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!fix || !ward) return setState({});
    let live = true;
    setState({ busy: true });
    call<{ houses: HouseSummary[] }>('NearbyHouses', { ward, lat: fix.lat, lng: fix.lng }).then(
      (r) => live && setState({ houses: r.houses }),
      (e) => live && setState({ error: errorMessage(e) }),
    );
    return () => {
      live = false;
    };
  }, [fix?.lat, fix?.lng, ward, n]); // eslint-disable-line react-hooks/exhaustive-deps

  const houses = state.houses ?? [];
  // A house picked earlier stays listed even if the location moved since.
  const shown = picked && picked.id !== NEW_HOUSE && !houses.some((h) => h.id === picked.id) ? [{ id: picked.id, label: picked.label ?? 'Picked house' } as HouseSummary, ...houses] : houses;
  return (
    <div className="houses" role="radiogroup">
      {!fix ? <p className="muted">Capture the location above to see houses already registered here.</p> : null}
      {state.busy ? <p className="muted">Looking for houses within {HOUSE_NEAR_M} m…</p> : null}
      {state.error ? (
        <p className="warn">
          Could not look up houses nearby. {state.error}{' '}
          <button type="button" onClick={() => setN((x) => x + 1)}>
            Try again
          </button>
        </p>
      ) : null}
      {fix && state.houses && !houses.length ? <p className="muted">No houses registered within {HOUSE_NEAR_M} m. Add it as a new house.</p> : null}
      {shown.map((h) => (
        <label key={h.id} className={`check house${picked?.id === h.id ? ' on' : ''}`}>
          <input type="radio" name="house" disabled={disabled} checked={picked?.id === h.id} onChange={() => set({ id: h.id, label: h.label })} />
          <span>
            <b>{h.label}</b>
            {h.m != null ? <span className="muted"> · {h.m} m away</span> : null}
            <br />
            <span className="muted small">
              {[h.buildingType, h.families && `${h.families} famil${h.families === 1 ? 'y' : 'ies'}`].filter(Boolean).join(', ')}
              {h.buildingType || h.families ? <br /> : null}
              {h.visits != null ? houseHistory(h) : ''}
            </span>
            {h.mixedCount >= 2 ? <span className="chip warn-chip">Repeat mixed</span> : null}
          </span>
        </label>
      ))}
      <label className={`check house${picked?.id === NEW_HOUSE ? ' on' : ''}`}>
        <input type="radio" name="house" disabled={disabled} checked={picked?.id === NEW_HOUSE} onChange={() => set({ id: NEW_HOUSE })} />
        <span>
          <b>➕ New house</b>
          <br />
          <span className="muted small">Not in the list: add its details below.</span>
        </span>
      </label>
    </div>
  );
}

interface InputProps {
  field: Exclude<Field, { type: 'section' }>;
  answers: Answers;
  set: (id: string, v: unknown) => void;
  disabled?: boolean;
  ward?: string;
  autoLocate?: boolean;
}

function Input({ field, answers, set, disabled, ward, autoLocate }: InputProps) {
  const value = answers[field.id];
  const str = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const otherKey = `${field.id}__other`;
  const otherBox = (
    <input
      aria-label="Describe other"
      placeholder="Describe"
      disabled={disabled}
      value={String(answers[otherKey] ?? '')}
      onChange={(e) => set(otherKey, e.target.value)}
    />
  );
  switch (field.type) {
    case 'text':
    case 'textarea': {
      const box =
        field.type === 'text' ? (
          <input disabled={disabled} placeholder={field.placeholder} value={str} onChange={(e) => set(field.id, e.target.value)} />
        ) : (
          <textarea disabled={disabled} placeholder={field.placeholder} rows={3} value={str} onChange={(e) => set(field.id, e.target.value)} />
        );
      if (!field.geocodeFrom || disabled) return box;
      return (
        <GeocodedText value={str} fix={answers[field.geocodeFrom] as GeoFix | undefined} set={(v) => set(field.id, v)}>
          {box}
        </GeocodedText>
      );
    }
    case 'phone':
      return <input disabled={disabled} inputMode="tel" maxLength={10} placeholder="10-digit mobile" value={str} onChange={(e) => set(field.id, e.target.value.replace(/\D/g, ''))} />;
    case 'date':
    case 'time':
      return <input type={field.type} disabled={disabled} value={str} onChange={(e) => set(field.id, e.target.value)} />;
    case 'number':
      return (
        <span className="row" style={{ alignItems: 'center', gap: 8 }}>
          <input type="number" inputMode="decimal" step="any" min={field.min} max={field.max} disabled={disabled} value={str} onChange={(e) => set(field.id, e.target.value)} />
          {field.unit ? <span className="muted">{field.unit}</span> : null}
        </span>
      );
    case 'select':
      return (
        <>
          <select disabled={disabled} value={str} onChange={(e) => set(field.id, e.target.value)}>
            <option value="">Choose</option>
            {(field.other ? [...field.options, OTHER] : field.options).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          {value === OTHER ? otherBox : null}
        </>
      );
    case 'street':
      return <StreetField value={str} ward={ward} disabled={disabled} set={(v) => set(field.id, v)} />;
    case 'choice': {
      const options = field.other ? [...field.options, OTHER] : field.options;
      return (
        <div className="options" role="radiogroup">
          {options.map((o) => (
            <label key={o} className="check">
              <input type="radio" name={field.id} disabled={disabled} checked={value === o} onChange={() => set(field.id, o)} />
              {o}
            </label>
          ))}
          {value === OTHER ? otherBox : null}
        </div>
      );
    }
    case 'multi': {
      const list = Array.isArray(value) ? (value as string[]) : [];
      const options = field.other ? [...field.options, OTHER] : field.options;
      return (
        <div className="options">
          {options.map((o) => (
            <label key={o} className="check">
              <input
                type="checkbox"
                disabled={disabled}
                checked={list.includes(o)}
                onChange={(e) => set(field.id, e.target.checked ? [...list, o] : list.filter((x) => x !== o))}
              />
              {o}
            </label>
          ))}
          {list.includes(OTHER) ? otherBox : null}
        </div>
      );
    }
    case 'photo':
      return <PhotoField field={field} value={value} disabled={disabled} set={(v) => set(field.id, v)} />;
    case 'house':
      return <HouseField value={value} fix={answers[field.near] as GeoFix | undefined} ward={ward} disabled={disabled} set={(v) => set(field.id, v)} />;
    case 'location':
      return (
        <LocationField
          value={value}
          disabled={disabled}
          auto={autoLocate}
          fromPhoto={!!field.fromPhoto}
          photoFix={field.fromPhoto ? ((answers[field.fromPhoto] as GeoFix[] | undefined) ?? [])[0] : undefined}
          map={field.map}
          set={(v) => set(field.id, v)}
        />
      );
  }
}

export function FormFields({
  form,
  answers,
  set = () => {},
  errors = {},
  missing = [],
  disabled,
  ward,
  autoLocate = true,
}: {
  form: FormDef;
  answers: Answers;
  set?: (id: string, value: unknown) => void;
  errors?: Record<string, string>;
  /** Questions to flag as still unanswered on a saved report. */
  missing?: string[];
  disabled?: boolean;
  ward?: string;
  /** Capture the location as soon as the form opens (new reports; not when correcting from afar). */
  autoLocate?: boolean;
}) {
  return (
    <div className="fields">
      {form.fields
        .filter((f) => isVisible(f, answers, form))
        .map((f) =>
          f.type === 'section' ? (
            <div key={f.id} className="form-section">
              <h3>{f.label}</h3>
              {f.help ? <p className="muted">{f.help}</p> : null}
            </div>
          ) : (
            <div key={f.id} className={`field${errors[f.id] ? ' has-error' : ''}${missing.includes(f.id) ? ' is-missing' : ''}`} id={`field-${f.id}`}>
              <div className="field-label">
                {f.label}
                {isRequired(f, answers) ? <span className="req"> *</span> : null}
                {missing.includes(f.id) ? <span className="chip warn-chip">Missing</span> : null}
              </div>
              {f.help ? <small className="muted">{f.help}</small> : null}
              <Input field={f} answers={answers} set={set} disabled={disabled} ward={ward} autoLocate={autoLocate} />
              {errors[f.id] ? <small className="error">{errors[f.id]}</small> : null}
            </div>
          ),
        )}
    </div>
  );
}
