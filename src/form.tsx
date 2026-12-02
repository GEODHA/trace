// Renders a form definition. The same component fills a draft and shows the signed-out preview.
import { useEffect, useRef, useState } from 'react';
import { OTHER, isRequired, isVisible, type Answers, type Field, type FormDef, type GeoFix } from '@shared/forms';
import { Camera } from './camera';
import { isDraftPhoto, type DraftPhoto } from './drafts';
import { getFix, mapLink } from './lib';

function Thumb({ photo, onRemove }: { photo: DraftPhoto; onRemove?: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(photo.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo.blob]);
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

function PhotoField({ field, value, set, disabled }: { field: Extract<Field, { type: 'photo' }>; value: unknown; set: (v: DraftPhoto[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const photos = (Array.isArray(value) ? value : []).filter(isDraftPhoto);
  const max = field.max ?? 10;
  return (
    <>
      {photos.length ? (
        <div className="thumbs">
          {photos.map((p) => (
            <Thumb key={p.key} photo={p} onRemove={disabled ? undefined : () => set(photos.filter((x) => x.key !== p.key))} />
          ))}
        </div>
      ) : null}
      {photos.length < max ? (
        <button type="button" className="camera-btn" disabled={disabled} onClick={() => setOpen(true)}>
          📷 {photos.length ? 'Take another photo' : 'Take photo'}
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

function LocationField({ value, set, disabled }: { value: unknown; set: (v: GeoFix) => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fix = value as GeoFix | undefined;
  const locate = async () => {
    setBusy(true);
    setError('');
    try {
      set(await getFix());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Capture once when a new report opens, so the supervisor does not have to remember to.
  const tried = useRef(false);
  useEffect(() => {
    if (!disabled && !fix && !tried.current) {
      tried.current = true;
      void locate();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <p className={fix ? 'ok' : error ? 'error' : 'muted'}>
      {fix ? (
        <>
          Captured{fix.accuracyM != null ? `, ±${fix.accuracyM} m` : ''}.{' '}
          <a href={mapLink(fix)} target="_blank" rel="noopener noreferrer">
            Check on map
          </a>{' '}
        </>
      ) : (
        error || 'Not captured yet. '
      )}
      <button
        type="button"
        disabled={disabled || busy}
        onClick={() => void locate()}
      >
        {busy ? 'Locating…' : fix ? 'Update location' : 'Capture location'}
      </button>
    </p>
  );
}

function Input({ field, answers, set, disabled }: { field: Exclude<Field, { type: 'section' }>; answers: Answers; set: (id: string, v: unknown) => void; disabled?: boolean }) {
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
      return <input disabled={disabled} placeholder={field.placeholder} value={str} onChange={(e) => set(field.id, e.target.value)} />;
    case 'textarea':
      return <textarea disabled={disabled} placeholder={field.placeholder} rows={3} value={str} onChange={(e) => set(field.id, e.target.value)} />;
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
        <select disabled={disabled} value={str} onChange={(e) => set(field.id, e.target.value)}>
          <option value="">Choose</option>
          {(field.other ? [...field.options, OTHER] : field.options).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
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
    case 'location':
      return <LocationField value={value} disabled={disabled} set={(v) => set(field.id, v)} />;
  }
}

export function FormFields({
  form,
  answers,
  set = () => {},
  errors = {},
  disabled,
}: {
  form: FormDef;
  answers: Answers;
  set?: (id: string, value: unknown) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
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
            <div key={f.id} className={`field${errors[f.id] ? ' has-error' : ''}`} id={`field-${f.id}`}>
              <div className="field-label">
                {f.label}
                {isRequired(f, answers) ? <span className="req"> *</span> : null}
              </div>
              {f.help ? <small className="muted">{f.help}</small> : null}
              <Input field={f} answers={answers} set={set} disabled={disabled} />
              {errors[f.id] ? <small className="error">{errors[f.id]}</small> : null}
            </div>
          ),
        )}
    </div>
  );
}
