import 'leaflet/dist/leaflet.css';
import { getDownloadURL, ref } from 'firebase/storage';
import L from 'leaflet';
import type { GeoFix } from '@shared/forms';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import WARD_BOUNDARIES from './data/ward-boundaries.json';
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

// ---------- Brand ----------

/** Seven rays on the left half of the sun, from straight up to straight down. */
const RAYS = [90, 120, 150, 180, 210, 240, 270].map((deg) => {
  const a = (deg * Math.PI) / 180;
  const at = (r: number) => [Math.round(455 + Math.cos(a) * r), Math.round(513 - Math.sin(a) * r)] as const;
  const [x1, y1] = at(172);
  const [x2, y2] = at(245);
  return { x1, y1, x2, y2 };
});

/**
 * The Geodha mark (sun, leaf and water) drawn from the app icon, so it stays sharp at any size.
 * Fills keep the brand colours; the outline follows `--logo-ink`, which turns light in dark mode.
 */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="196 250 548 526" aria-hidden="true">
      <g stroke="var(--logo-ink)" strokeWidth={26}>
        {RAYS.map((r, i) => (
          <line key={i} {...r} />
        ))}
        <circle cx={455} cy={513} r={143} fill="#FFCC00" />
        <circle cx={568} cy={513} r={143} fill="#0099FF" />
        <path d="M568 370a143 143 0 0 0 0 286Z" fill="#66CC00" stroke="none" />
        <circle cx={568} cy={513} r={143} fill="none" />
        <line x1={568} y1={370} x2={568} y2={656} />
      </g>
    </svg>
  );
}

// ---------- Icons ----------

/** Line icons on a 24px grid, 2px stroke. Add new ones in the same style. */
const ICONS = {
  report: <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />,
  complete: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </>
  ),
  data: (
    <>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" />
      <path d="M9 3v15M15 6v15" />
    </>
  ),
  truck: (
    <>
      <path d="M14 17V6a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v11h2M14 17H9M14 9h4l4 4v4h-2" />
      <circle cx="6.5" cy="17.5" r="2" />
      <circle cx="17.5" cy="17.5" r="2" />
    </>
  ),
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" />,
  chart: <path d="M3 3v18h18M7.5 16v-4M12 16V8M16.5 16v-6" />,
  setup: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  camera: (
    <>
      <path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof ICONS;

export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

// ---------- Maps ----------

/** Marker and outline colours must be literal values because Leaflet draws SVG attributes. Keep them in step with DESIGN.md. */
export const MAP_COLORS = { blackspot: '#C93333', available: '#16864F', locked: '#C27C0E', vacant: '#788577' };
/** One marker colour per form on Field data, matching the form cards on the home page (green first, blue second). */
export const FORM_COLORS: Record<string, string> = { 'commercial-generator': '#16864F', 'building-owner': '#2863A7' };
const MAP_INK = '#18231C';
const WARD_LINE = '#116D41';

type WardOutline = { name: string; coordinates: [number, number][] };
const OUTLINES = WARD_BOUNDARIES as unknown as Record<string, WardOutline>;
/** Every pilot ward that has an outline in src/data/ward-boundaries.json (see scripts/import-wards.mjs). */
export const MAPPED_WARDS = Object.keys(OUTLINES);

export interface MapPoint {
  lat: number;
  lng: number;
  color: string;
  popup: string;
  /** With `onPick` on the map, the popup offers a button that passes this id back. */
  id?: string;
}

/**
 * OpenStreetMap with coloured circle markers and pilot-ward outlines, centred on Bengaluru until
 * there is something to show. `focus` picks one ward to emphasise and zoom to. With `onPick`, a
 * point's popup has a button (`pickLabel`) that hands its `id` back, e.g. to open that entry.
 * With `onSelect`, clicking a point that has an `id` hands it back at once, e.g. to preview it below the map.
 */
export function MapView({
  points,
  wards = MAPPED_WARDS,
  focus,
  onPick,
  pickLabel = 'Open',
  onSelect,
}: {
  points: MapPoint[];
  wards?: readonly string[];
  focus?: string | null;
  onPick?: (id: string) => void;
  pickLabel?: string;
  onSelect?: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const select = useRef(onSelect);
  select.current = onSelect;
  const map = useRef<{ map: L.Map; outlines: L.LayerGroup; markers: L.LayerGroup }>(null);
  const wardKey = wards.join(',');
  // Callers rebuild `points` on every render; redraw (and re-zoom) only when the points really change.
  const pointsKey = JSON.stringify(points);

  useEffect(() => {
    const m = L.map(el.current!, { scrollWheelZoom: false }).setView([12.9716, 77.5946], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    // Ward names sit above the outlines but under the markers, so they never hide a point.
    m.createPane('wardLabels').style.zIndex = '450';
    map.current = { map: m, outlines: L.layerGroup().addTo(m), markers: L.layerGroup().addTo(m) };
    return () => void m.remove();
  }, []);

  useEffect(() => {
    const { map: m, outlines, markers } = map.current!;
    const points = JSON.parse(pointsKey) as MapPoint[];
    outlines.clearLayers();
    markers.clearLayers();
    const shown = wardKey ? wardKey.split(',').filter((id) => OUTLINES[id]) : [];
    let focusBounds: L.LatLngBounds | null = null;
    for (const id of shown) {
      const on = !focus || id === focus;
      const poly = L.polygon(OUTLINES[id]!.coordinates, {
        color: on ? WARD_LINE : MAP_INK,
        weight: on ? 3 : 1.5,
        opacity: on ? 0.9 : 0.35,
        dashArray: on ? undefined : '4 6',
        fillColor: WARD_LINE,
        fillOpacity: on ? 0.08 : 0,
        interactive: false,
        // CSS on this class overrides the colours above so outlines follow light and dark mode.
        className: on ? 'ward-outline' : 'ward-outline dim',
      }).addTo(outlines);
      // With a ward in focus, only its name is shown; the neighbours' names would crowd it.
      if (on) poly.bindTooltip(OUTLINES[id]!.name, { permanent: true, direction: 'center', className: 'ward-label', pane: 'wardLabels' });
      if (on) focusBounds = focusBounds ? focusBounds.extend(poly.getBounds()) : poly.getBounds();
    }
    for (const p of points) {
      // Built from DOM nodes, so the text never needs escaping.
      const box = document.createElement('div');
      box.className = 'map-popup';
      for (const line of p.popup.split('\n')) box.append(Object.assign(document.createElement('div'), { textContent: line }));
      const pickable = !!p.id && !!pick.current;
      if (pickable) {
        const button = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: pickLabel });
        button.addEventListener('click', () => pick.current?.(p.id!));
        box.append(button);
      }
      // Pickable points are a little bigger, so they are easy to tap.
      const selectable = !!p.id && !!select.current;
      const marker = L.circleMarker([p.lat, p.lng], { radius: pickable || selectable ? 9 : 7, color: MAP_INK, weight: 2, fillColor: p.color, fillOpacity: 1 })
        .bindPopup(box)
        .addTo(markers);
      if (selectable) marker.on('click', () => select.current?.(p.id!));
    }
    // Zoom to the points, and to the emphasised ward(s) when one is chosen or there are no points.
    let bounds = points.length ? L.latLngBounds(points.map((p) => [p.lat, p.lng])) : null;
    if (focusBounds && (focus || !bounds)) bounds = bounds ? bounds.extend(focusBounds) : focusBounds;
    if (bounds) m.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
  }, [pointsKey, wardKey, focus]);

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
