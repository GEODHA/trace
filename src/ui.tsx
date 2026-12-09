import 'leaflet/dist/leaflet.css';
import { getDownloadURL, ref } from 'firebase/storage';
import L from 'leaflet';
import type { GeoFix } from '@shared/forms';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, getFix, storage, useLoad } from './lib';

export const Wait = ({ error }: { error?: unknown }) => <p className={error ? 'error' : 'muted'}>{error ? errorMessage(error) : 'Loading…'}</p>;

export const Err = ({ children }: { children?: string }) => (children ? <p className="error">{children}</p> : null);

export function Photo({ path }: { path: string }) {
  const { data } = useLoad(() => getDownloadURL(ref(storage, path)), [path]);
  return (
    <a href={data} target="_blank" rel="noopener noreferrer">
      <img className="photo" src={data} alt="Blackspot" />
    </a>
  );
}

/** Marker colours must be literal values because Leaflet draws SVG attributes. */
export const MAP_COLORS = { blackspot: '#C93333', available: '#16864F', locked: '#C27C0E', vacant: '#788577' };

export interface MapPoint {
  lat: number;
  lng: number;
  color: string;
  popup: string;
}

/** OpenStreetMap with coloured circle markers, centred on Bengaluru until there are points. */
export function MapView({ points }: { points: MapPoint[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: L.Map; layer: L.LayerGroup }>(null);

  useEffect(() => {
    const m = L.map(el.current!, { scrollWheelZoom: false }).setView([12.9716, 77.5946], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    map.current = { map: m, layer: L.layerGroup().addTo(m) };
    return () => void m.remove();
  }, []);

  useEffect(() => {
    const { map: m, layer } = map.current!;
    layer.clearLayers();
    for (const p of points) {
      L.circleMarker([p.lat, p.lng], { radius: 7, color: '#fff', weight: 2, fillColor: p.color, fillOpacity: 0.95 })
        .bindPopup(p.popup.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\n/g, '<br>'))
        .addTo(layer);
    }
    if (points.length) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [28, 28], maxZoom: 16 });
  }, [points]);

  return <div ref={el} className="map" />;
}

/**
 * A full-screen map with a fixed pin in the middle: drag the map under the pin, then "Use this
 * spot". Opens on `start` (else the phone's location, else Bengaluru); `mark` is shown as a dot,
 * e.g. where the photo was taken.
 */
export function MapPicker({ start, mark, onPick, onClose }: { start?: GeoFix | null; mark?: GeoFix | null; onPick: (p: GeoFix) => void; onClose: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const locate = async () => {
    setLocating(true);
    setError('');
    try {
      const fix = await getFix();
      map.current?.setView([fix.lat, fix.lng], 19);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    const centre = start ?? mark;
    const m = L.map(el.current!, { zoomControl: true }).setView(centre ? [centre.lat, centre.lng] : [12.9716, 77.5946], centre ? 19 : 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    if (mark) L.circleMarker([mark.lat, mark.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#2563eb', fillOpacity: 0.95 }).bindTooltip('Photo').addTo(m);
    map.current = m;
    if (!centre) void locate();
    return () => void m.remove();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="picker" role="dialog" aria-label="Pick the location on the map">
      <div className="picker-map">
        <div ref={el} className="picker-leaflet" />
        <div className="picker-pin" aria-hidden="true">
          📍
        </div>
      </div>
      <div className="camera-bar">
        <p className="camera-ok">{error || 'Move the map so the pin is on the spot.'}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" disabled={locating} onClick={() => void locate()}>
            {locating ? 'Locating…' : 'My location'}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              const c = map.current!.getCenter();
              onPick({ lat: Number(c.lat.toFixed(7)), lng: Number(c.lng.toFixed(7)), accuracyM: null });
            }}
          >
            Use this spot
          </button>
        </div>
      </div>
    </div>
  );
}
