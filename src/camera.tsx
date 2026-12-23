// Live, geotagged photos. The in-app viewfinder (getUserMedia) means a photo cannot be picked from
// the gallery; GPS is watched while the camera is open and stamped on the photo with the time.
import { useEffect, useRef, useState } from 'react';
import type { GeoFix } from '@shared/forms';
import type { DraftPhoto } from './drafts';

const MAX_SIDE = 1600;
/** A fix older or coarser than this is not good enough to tag a photo with. */
const MAX_AGE_MS = 60_000;
const GOOD_ACCURACY_M = 50;
/** Fallback picker: a photo whose file is older than this was not taken just now. */
const FRESH_MS = 5 * 60_000;

type Fix = GeoFix & { at: number };

function useWatchedFix(active: boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!active) return;
    if (!navigator.geolocation) return setError('This browser cannot read your location.');
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setError('');
        setFix({ lat: coords.latitude, lng: coords.longitude, accuracyM: Math.round(coords.accuracy) || null, at: Date.now() });
      },
      (err) =>
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location is blocked. Allow location for this site in your browser settings, then reopen the camera.'
            : 'Still looking for your location. Move to open sky.',
        ),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);
  return { fix, error };
}

/** Draws the image scaled down, with a stamp of time and place along the bottom. */
async function render(source: CanvasImageSource, width: number, height: number, fix: GeoFix, at: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width * scale), height: Math.round(height * scale) });
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const size = Math.max(14, Math.round(canvas.width / 45));
  const lines = [
    new Date(at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }),
    `${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)}${fix.accuracyM != null ? `  ±${fix.accuracyM} m` : ''}`,
  ];
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, canvas.height - size * 3.2, canvas.width, size * 3.2);
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  lines.forEach((l, i) => ctx.fillText(l, size * 0.7, canvas.height - size * (2 - i * 1.25)));
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the photo'))), 'image/jpeg', 0.8));
  return blob.arrayBuffer();
}

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Full-screen camera. Calls onPhoto with a stamped photo, or onClose. */
export function Camera({ onPhoto, onClose }: { onPhoto: (p: DraftPhoto) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);
  const { fix, error: fixError } = useWatchedFix(true);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let live = true;
    let s: MediaStream | null = null;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('This browser cannot open the camera inside the app.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((m) => {
        if (!live) return m.getTracks().forEach((t) => t.stop());
        s = m;
        setStream(m);
      })
      .catch((e: Error) =>
        setCameraError(
          e.name === 'NotAllowedError'
            ? 'Camera is blocked. Allow the camera for this site in your browser settings, or use the phone camera below.'
            : 'Could not open the camera. Use the phone camera below.',
        ),
      );
    return () => {
      live = false;
      s?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
  }, [stream]);

  const fresh = fix && now - fix.at < MAX_AGE_MS ? fix : null;
  const good = fresh && (fresh.accuracyM == null || fresh.accuracyM <= GOOD_ACCURACY_M);

  const shoot = async () => {
    const v = video.current;
    if (!v || !fresh || !v.videoWidth) return;
    setBusy(true);
    try {
      const at = Date.now();
      const bytes = await render(v, v.videoWidth, v.videoHeight, fresh, at);
      onPhoto({ key: newKey(), bytes, capturedAt: at, lat: fresh.lat, lng: fresh.lng, accuracyM: fresh.accuracyM });
    } finally {
      setBusy(false);
    }
  };

  // Fallback for browsers without in-app camera access: the phone's own camera, checked for freshness.
  const fallback = () => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.setAttribute('capture', 'environment');
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (Date.now() - file.lastModified > FRESH_MS) {
        setCameraError('That photo was not taken just now. Take a new photo with the camera.');
        return;
      }
      if (!fresh) {
        setCameraError('Waiting for your location before a photo can be saved.');
        return;
      }
      setBusy(true);
      try {
        const bitmap = await createImageBitmap(file);
        const at = Date.now();
        const bytes = await render(bitmap, bitmap.width, bitmap.height, fresh, at);
        onPhoto({ key: newKey(), bytes, capturedAt: at, lat: fresh.lat, lng: fresh.lng, accuracyM: fresh.accuracyM });
      } finally {
        setBusy(false);
      }
    };
    input.click();
  };

  return (
    <div className="camera" role="dialog" aria-label="Camera">
      {stream ? <video ref={video} autoPlay playsInline muted /> : <div className="camera-empty">{cameraError || 'Opening camera…'}</div>}
      <div className="camera-bar">
        <p className={good ? 'camera-ok' : 'camera-warn'}>
          {fresh
            ? `Location ${good ? 'locked' : 'rough'}${fresh.accuracyM != null ? `, ±${fresh.accuracyM} m` : ''}${good ? '' : '. Wait a moment for a better fix.'}`
            : fixError || 'Finding your location…'}
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" onClick={onClose} disabled={busy}>
            Close
          </button>
          {stream ? (
            <button type="button" className="shutter" aria-label="Take photo" disabled={!fresh || busy} onClick={shoot} />
          ) : (
            <button type="button" className="primary" disabled={busy} onClick={fallback}>
              Use phone camera
            </button>
          )}
        </div>
        {stream && cameraError ? <p className="camera-warn">{cameraError}</p> : null}
      </div>
    </div>
  );
}
