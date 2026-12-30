// La mappa 3D: volare, segnare, illuminare col sole vero, misurare, tornare indietro negli anni.
import * as gl from '../vendor/maplibre/maplibre-gl.mjs';
import { h, numero } from './base.js';
import { sole, sposta, rotta, verso } from './sole.js';
import { COPERTI, GIORNO, SFUMA, stile } from './stile-mappa.js';

export let mappa;
const pronta = {}; pronta.p = new Promise((ok) => { pronta.ok = ok; });
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ascolta = {};
export const quando = (che, f) => { ascolta[che] = f; };
const S = { sfondo: 'mappa', perni: new Map(), presa: null, orbita: 0, luce: null };

export function crea(dove) {
  mappa = new gl.Map({ container: dove, style: stile(), center: [11, 34], zoom: 2.3, maxPitch: 84, attributionControl: false, canvasContextAttributes: { antialias: true, preserveDrawingBuffer: false }, locale: { 'NavigationControl.ZoomIn': 'Avvicina', 'NavigationControl.ZoomOut': 'Allontana', 'NavigationControl.ResetBearing': 'Nord in alto; trascina per ruotare', 'AttributionControl.ToggleAttribution': 'Da dove vengono i dati' } });
  mappa.addControl(new gl.NavigationControl({ visualizePitch: true }), 'top-right');
  mappa.addControl(new gl.ScaleControl({ maxWidth: 110 }), 'bottom-right');
  mappa.addControl(new gl.AttributionControl({ compact: true }), 'bottom-right');
  mappa.on('load', () => pronta.ok());
  mappa.on('error', (e) => { if (/webgl|context/i.test(e.error?.message || '')) ascolta.guasto?.(e.error); });
  mappa.on('click', (e) => { if (S.presa) S.presa(e.lngLat); else ascolta.clic?.(e.lngLat, nomeQui(e.point)); });
  for (const e of ['mousedown', 'touchstart', 'wheel']) mappa.on(e, fermaOrbita);
  mappa.on('moveend', () => { if (S.luce) ombreEdifici(); });
  mappa.on('sourcedata', (e) => { if (S.luce && e.sourceId === 'osm' && e.isSourceLoaded) ombreEdifici(); });
  return pronta.p;
}
const dati = async (id, features) => { await pronta.p; mappa.getSource(id)?.setData({ type: 'FeatureCollection', features }); };
const punto = (lon, lat, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lon, lat] } });
const linea = (coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });
const area = (anello, properties = {}) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [anello] } });

// ------------------------------------------------ muoversi
export async function vola({ lat, lon, zoom = 17, inclina = 62, giro = -20, orbita = false, riquadro }) {
  await pronta.p; fermaOrbita();
  if (riquadro) { const [s, n, w, e] = riquadro; if (Math.max(n - s, e - w) > 0.012) { mappa.fitBounds([[w, s], [e, n]], { padding: 60, maxZoom: zoom, duration: calmo ? 0 : 3500 }); return; } }
  const lontano = mappa.getCenter().distanceTo(new gl.LngLat(lon, lat)) > 3e5;
  mappa.flyTo({ center: [lon, lat], zoom, pitch: inclina, bearing: giro, duration: calmo ? 0 : lontano ? 5200 : 2400, curve: 1.5, essential: false });
  if (orbita && !calmo) mappa.once('moveend', () => { if (mappa.getCenter().distanceTo(new gl.LngLat(lon, lat)) < 400) gira(); });
}
export function gira() {
  fermaOrbita();
  let t = performance.now();
  const passo = (o) => { mappa.setBearing(mappa.getBearing() + Math.min(50, o - t) * (mappa.getZoom() < 4 ? 0 : 0.006)); if (mappa.getZoom() < 4) { const c = mappa.getCenter(); mappa.setCenter([c.lng + Math.min(50, o - t) * 0.0028, c.lat]); } t = o; S.orbita = requestAnimationFrame(passo); };
  S.orbita = requestAnimationFrame(passo); ascolta.orbita?.(true);
}
export function fermaOrbita() { if (S.orbita) { cancelAnimationFrame(S.orbita); S.orbita = 0; ascolta.orbita?.(false); } }
export const orbita = () => (S.orbita ? fermaOrbita() : gira());
export async function mostraTutto(p) {
  await pronta.p;
  if (!p.length) return; if (p.length === 1) return vola({ ...p[0], zoom: 15 });
  const b = new gl.LngLatBounds(); for (const x of p) b.extend([x.lon, x.lat]);
  fermaOrbita(); mappa.fitBounds(b, { padding: 90, maxZoom: 16, duration: calmo ? 0 : 2500 });
}
// Gli occhi di chi ha scattato: dal punto, all'altezza di una persona, nella direzione della foto.
export async function guardaDa({ lat, lon, direzione = 0 }) {
  await pronta.p; fermaOrbita();
  const suolo = mappa.queryTerrainElevation([lon, lat]) || 0;
  mappa.easeTo({ ...mappa.calculateCameraOptionsFromCameraLngLatAltRotation([lon, lat], suolo + 12, direzione, 80), duration: calmo ? 0 : 2800 });
}
export const riquadroVisibile = () => { const b = mappa.getBounds(); return [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]; };

// ------------------------------------------------ sfondo e rilievo
const acceso = (id, si) => mappa.getLayer(id) && mappa.setLayoutProperty(id, 'visibility', si ? 'visible' : 'none');
export async function sfondo(quale) {
  await pronta.p; S.sfondo = quale;
  const s = quale === 'satellite';
  mappa.setPaintProperty('satellite', 'raster-opacity', s ? 1 : SFUMA); for (const id of COPERTI) acceso(id, !s);
  mappa.setPaintProperty('edifici', 'fill-extrusion-opacity', s ? 0.55 : 0.92);
  if (!s) await passato(null);
}
export async function rilievo(si) {
  await pronta.p;
  mappa.setTerrain(si ? { source: 'rilievo', exaggeration: 1.15 } : null);
}
// Uno strato di piastrelle sopra il satellite: un anno passato, o la foto del satellite di un giorno preciso.
async function strato(id, tiles, maxzoom, attribution, tileSize = 256) {
  await pronta.p;
  if (mappa.getLayer(id)) mappa.removeLayer(id);
  if (mappa.getSource(id)) mappa.removeSource(id);
  if (!tiles) return;
  mappa.addSource(id, { type: 'raster', tiles: [tiles], tileSize, maxzoom, attribution });
  mappa.addLayer({ id, type: 'raster', source: id, paint: { 'raster-fade-duration': 150 } }, 'piste');
}
export const passato = (url) => strato('passato', url, 19, 'Satellite storico: Esri World Imagery Wayback');
export async function satelliteDelGiorno(giorno) {
  await strato('giorno', giorno && `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${giorno}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, 9, 'Satellite del giorno: NASA EOSDIS GIBS, VIIRS');
  for (const id of ['edifici', 'uso', 'verde', 'acqua']) if (S.sfondo !== 'satellite' || id === 'edifici') acceso(id, !giorno);
}

// ------------------------------------------------ perni
export function segna(id, { lat, lon, tipo = 'luogo', nome = '', foto, numero: n, incerto, clic }) {
  togli(id);
  const e = h(`button.perno.${tipo}${incerto ? '.incerto' : ''}`, { type: 'button', title: nome, 'aria-label': nome || 'Punto', onclick: (x) => { x.stopPropagation(); clic?.(); } }, foto ? h('img', { src: foto, alt: '', loading: 'lazy' }) : h('i', {}, n ?? ''), nome && !foto && h('span', {}, nome));
  const m = new gl.Marker({ element: e, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(mappa);
  S.perni.set(id, m);
  return m;
}
export function togli(inizio) { for (const [k, m] of S.perni) if (k === inizio || k.startsWith(inizio + '/')) { m.remove(); S.perni.delete(k); } }
export function togliTutti(inizio) { for (const [k, m] of S.perni) if (k.startsWith(inizio)) { m.remove(); S.perni.delete(k); } }
let bolla;
export function fumetto(p, dentro) { bolla?.remove(); bolla = p && new gl.Popup({ offset: 8, maxWidth: '280px', closeButton: false }).setLngLat([p.lon, p.lat]).setDOMContent(dentro).addTo(mappa); }
export function evidenzia(id) { for (const [k, m] of S.perni) m.getElement().classList.toggle('scelto', k === id); }

// ------------------------------------------------ disegni
export const calore = (p) => dati('calore', p.map(([lon, lat, v]) => punto(lon, lat, { p: Math.max(0.02, v) })));
export const trovati = (p) => dati('trovati', p.map((x) => punto(x.lon, x.lat, { primo: Boolean(x.primo) })));
export const traccia = (linee) => dati('traccia', linee.map((l) => linea(l.map((p) => [p.lon, p.lat]))));
function arco(a, b) {  // grande cerchio
  const r = rotta({ lat: a.lat, lng: a.lon }, { lat: b.lat, lng: b.lon }), n = 48, c = [];
  let prima = null;
  for (let i = 0; i <= n; i++) { const p = i === n ? { lat: b.lat, lng: b.lon } : azimut(a, r, i / n); if (prima != null) { while (p.lng - prima > 180) p.lng -= 360; while (p.lng - prima < -180) p.lng += 360; } prima = p.lng; c.push([p.lng, p.lat]); }
  return c;
}
const azimut = (a, r, f) => { const p = sposta({ lat: a.lat, lng: a.lon }, r.az, r.metri * f); return { lat: p.lat, lng: ((p.lng + 540) % 360) - 180 }; };
export const archi = (v) => dati('archi', v.map(([a, b]) => linea(arco(a, b))));
export function cono(p, direzione, focale35, verticale) {
  if (!p || !Number.isFinite(direzione)) return dati('cono', []);
  const f = focale35 > 0 ? 2 * Math.atan((verticale ? 12 : 18) / focale35) * 180 / Math.PI : 60, c = [[p.lon, p.lat]];
  for (let a = -f / 2; a <= f / 2 + 0.01; a += f / 16) { const q = sposta({ lat: p.lat, lng: p.lon }, direzione + a, 260); c.push([q.lng, q.lat]); }
  c.push([p.lon, p.lat]);
  return dati('cono', [area(c)]);
}
function edificiIn(punto) { return mappa.getLayer('edifici') ? mappa.queryRenderedFeatures(punto, { layers: ['edifici'] }) : []; }
const nomeQui = (p) => { const f = mappa.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: ['nomi-posti'].filter((l) => mappa.getLayer(l)) })[0]; return f?.properties.name || ''; };
let giroOrma = 0;
export async function orma(p) {  // accende l'edificio che sta sotto il punto
  await pronta.p;
  dati('orma', []);
  if (!p) { giroOrma++; return 0; }
  const cerca = () => {
    const dentro = (r, x, y) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; };
    const v = [];
    for (const f of mappa.querySourceFeatures('osm', { sourceLayer: 'building' })) for (const pol of f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]) if (dentro(pol[0], p.lon, p.lat)) v.push({ type: 'Feature', properties: { alto: f.properties.render_height || 6, basso: f.properties.render_min_height || 0 }, geometry: { type: 'Polygon', coordinates: pol } });
    const visti = new Set(), u = v.filter((f) => { const k = f.properties.alto + JSON.stringify(f.geometry.coordinates[0][0].map((x) => x.toFixed(5))); return !visti.has(k) && visti.add(k); });
    if (!u.length) {  // il punto è sul marciapiede: vale l'edificio più vicino, entro 25 metri
      let m = 25, q = null; const kx = 111320 * Math.cos(p.lat * Math.PI / 180);
      for (const f of mappa.querySourceFeatures('osm', { sourceLayer: 'building' })) for (const pol of f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]) for (let i = 1; i < pol[0].length; i++) {
        const [ax, ay] = [(pol[0][i - 1][0] - p.lon) * kx, (pol[0][i - 1][1] - p.lat) * 111320], [bx, by] = [(pol[0][i][0] - p.lon) * kx, (pol[0][i][1] - p.lat) * 111320], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l)), d = Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
        if (d < m) { m = d; q = { type: 'Feature', properties: { alto: f.properties.render_height || 6, basso: f.properties.render_min_height || 0 }, geometry: { type: 'Polygon', coordinates: pol } }; }
      }
      if (q) u.push(q);
    }
    for (const f of u) {  // un filo più grande dell'originale, così lo copre senza sfarfallare
      const a = f.geometry.coordinates[0], n = a.length - 1, cx = a.slice(0, n).reduce((t, c) => t + c[0], 0) / n, cy = a.slice(0, n).reduce((t, c) => t + c[1], 0) / n, r = Math.max(...a.map((c) => Math.hypot((c[0] - cx) * 75000, (c[1] - cy) * 111320))), k = 1 + 0.6 / Math.max(3, r);
      f.geometry = { type: 'Polygon', coordinates: f.geometry.coordinates.map((g) => g.map((c) => [cx + (c[0] - cx) * k, cy + (c[1] - cy) * k])) };
    }
    dati('orma', u);
    return u.length ? Math.max(...u.map((f) => f.properties.alto)) : 0;
  };
  const mia = ++giroOrma, qui = new gl.LngLat(p.lon, p.lat);
  for (let i = 0; i < 40 && mia === giroOrma; i++) {  // si aspetta di essere arrivati e che gli edifici ci siano; mentre la mappa gira non è mai «ferma»
    if (mappa.getZoom() >= 14.5 && mappa.getCenter().distanceTo(qui) < 500 && mappa.isSourceLoaded('osm')) { const alto = cerca(); if (alto || i > 25) return alto; }
    await new Promise((ok) => setTimeout(ok, 400));
  }
  return 0;
}

// ------------------------------------------------ sole e ombre vere
let inAttesa = 0;
export async function illumina(ms, p) {  // null per tornare alla luce neutra
  await pronta.p;
  if (Boolean(S.luce) !== (ms != null)) for (const [l, k, notte, di] of GIORNO) if (mappa.getLayer(l)) mappa.setPaintProperty(l, k, ms == null ? notte : di);
  if (ms == null) { S.luce = null; dati('ombre', []); dati('sole', []); mappa.setLight({ anchor: 'map', position: [1.4, 210, 35], color: '#fff4dc', intensity: 0.35 }); return; }
  const s = sole(ms, p.lat, p.lon);
  S.luce = { ...s, p };
  mappa.setLight({ anchor: 'map', position: [1.4, s.az, Math.max(5, Math.min(88, 90 - s.vista))], color: s.vista < 8 ? '#ffc27a' : '#fff4dc', intensity: s.vista > 0 ? 0.55 : 0.12 });
  if (s.vista > 0) {
    const l = { lat: p.lat, lng: p.lon }, a = sposta(l, s.az, 90), b = sposta(l, s.az + 180, Math.min(160, 12 / Math.tan(s.vista * Math.PI / 180)));
    dati('sole', [linea([[p.lon, p.lat], [a.lng, a.lat]], { che: 'sole' }), linea([[p.lon, p.lat], [b.lng, b.lat]], { che: 'ombra' })]);
  } else dati('sole', []);
  ombreEdifici();
}
export function ombreDi(edifici, { az, vista }, tetto = 4000) {  // ogni lato dell'edificio trascinato lungo l'ombra
  const fuori = [], k = 1 / Math.tan(vista * Math.PI / 180), d = (az + 180) * Math.PI / 180;
  for (const { anello, alto } of edifici.slice(0, tetto)) {
    const l = Math.min(500, alto * k), dy = Math.cos(d) * l / 111320, dx = Math.sin(d) * l / (111320 * Math.cos(anello[0][1] * Math.PI / 180)), via = anello.map(([x, y]) => [x + dx, y + dy]);
    fuori.push([via]);
    for (let i = 1; i < anello.length; i++) { const q = [anello[i - 1], anello[i], via[i], via[i - 1], anello[i - 1]]; let s = 0; for (let j = 1; j < 5; j++) s += (q[j][0] - q[j - 1][0]) * (q[j][1] + q[j - 1][1]); fuori.push([s > 0 ? q.reverse() : q]); }
  }
  return fuori;
}
function ombreEdifici() {
  if (inAttesa) return;  // mentre la mappa gira arrivano decine di avvisi al secondo: se ne serve uno alla volta
  inAttesa = setTimeout(() => {
    inAttesa = 0;
    if (!S.luce) return;
    if (S.luce.vista <= 1.5 || mappa.getZoom() < 14.5) return dati('ombre', []);
    const visti = new Set(), v = [], b = mappa.getBounds(), dentro = ([x, y]) => x > b.getWest() - 0.003 && x < b.getEast() + 0.003 && y > b.getSouth() - 0.003 && y < b.getNorth() + 0.003;
    for (const f of mappa.querySourceFeatures('osm', { sourceLayer: 'building' })) {
      if (f.properties.hide_3d) continue;
      for (const pol of f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]) { const a = pol[0], c = a[0].map((x) => x.toFixed(5)).join() + a.length; if (visti.has(c) || !dentro(a[0])) continue; visti.add(c); v.push({ anello: a, alto: f.properties.render_height || 6 }); }
    }
    dati('ombre', [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: ombreDi(v, S.luce) } }]);
  }, 220);
}

// ------------------------------------------------ prendere punti
export function prendi(quanti, passo) {  // promette i punti cliccati; passo(n) dice a che punto siamo; null se si rinuncia
  lascia(); fermaOrbita();
  return new Promise((ok) => {
    const p = [];
    mappa.getCanvas().style.cursor = 'crosshair'; passo?.(0);
    const fine = (r) => { S.presa = null; S.rinuncia = null; mappa.getCanvas().style.cursor = ''; removeEventListener('keydown', esc); ok(r); };
    const esc = (e) => { if (e.key === 'Escape') fine(null); };
    addEventListener('keydown', esc); S.rinuncia = () => fine(null);
    S.presa = (l) => { p.push({ lat: l.lat, lon: l.lng }); disegnaMisura(p); if (p.length === quanti) fine(p); else passo?.(p.length); };
  });
}
export const lascia = () => S.rinuncia?.();
export function disegnaMisura(p) { dati('misura', p.length > 1 ? [linea(p.map((x) => [x.lon, x.lat]))] : []); togli('misura'); p.forEach((x, i) => segna(`misura/${i}`, { ...x, tipo: 'misurato', nome: '' })); }
export function misura(p) {
  const r = rotta({ lat: p[0].lat, lng: p[0].lon }, { lat: p[1].lat, lng: p[1].lon });
  return { ...r, testo: `${r.metri < 1000 ? `${numero(r.metri, 1)} m` : `${numero(r.metri / 1000, 2)} km`} verso ${verso(r.az)} (${Math.round(r.az)}°)` };
}
export async function fotografa() {  // l'immagine della mappa, per il rapporto
  await pronta.p;
  return new Promise((ok) => { const via = setTimeout(() => ok(null), 4000); mappa.once('render', () => { clearTimeout(via); try { ok(mappa.getCanvas().toDataURL('image/jpeg', 0.85)); } catch { ok(null); } }); mappa.triggerRepaint(); });
}
