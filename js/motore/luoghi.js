// Indirizzi, meteo e ricerca di elementi, direttamente dai servizi aperti.
import { ErroreRete, Rete } from './rete.js';
const rete = new Rete(null);
let ultima = 0, fila = Promise.resolve();
const q = (o) => new URLSearchParams(o).toString();
function nominatim(dove, o) {  // regola di Nominatim: al massimo una richiesta al secondo
  const mia = fila.then(async () => { const w = 1100 - (Date.now() - ultima); if (w > 0) await new Promise((r) => setTimeout(r, w)); ultima = Date.now(); });
  fila = mia;
  return mia.then(async () => (await rete.scarica(`https://nominatim.openstreetmap.org/${dove}?${q({ ...o, format: 'jsonv2', 'accept-language': 'it' })}`)).json());
}
export async function indirizzo(lat, lon) {
  const d = await nominatim('reverse', { lat: lat.toFixed(6), lon: lon.toFixed(6), zoom: 18 });
  return { nome: d.display_name || 'Nessun indirizzo qui: mare o zona non mappata.' };
}
export async function cercaLuogo(t) {
  return (await nominatim('search', { q: t, limit: 6 })).map((r) => ({ nome: r.display_name, lat: +r.lat, lon: +r.lon, riquadro: r.boundingbox.map(Number) }));
}
const CIELO = { 0: 'sereno', 1: 'quasi sereno', 2: 'poco nuvoloso', 3: 'coperto', 45: 'nebbia', 48: 'nebbia', 51: 'pioviggine', 53: 'pioviggine', 55: 'pioviggine', 56: 'pioggia gelata', 57: 'pioggia gelata', 61: 'pioggia debole', 63: 'pioggia', 65: 'pioggia forte',
  66: 'pioggia gelata', 67: 'pioggia gelata', 71: 'neve debole', 73: 'neve', 75: 'neve forte', 77: 'nevischio', 80: 'rovesci', 81: 'rovesci', 82: 'rovesci forti', 85: 'rovesci di neve', 86: 'rovesci di neve', 95: 'temporale', 96: 'temporale con grandine', 99: 'temporale con grandine' };
export async function meteo(lat, lon, giorno) {
  const s = q({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), start_date: giorno, end_date: giorno, timezone: 'auto', hourly: 'temperature_2m,precipitation,cloud_cover,weather_code,wind_speed_10m,snow_depth' });
  for (const base of ['https://archive-api.open-meteo.com/v1/archive?', 'https://api.open-meteo.com/v1/forecast?']) {  // gli ultimi giorni non sono ancora in archivio
    let d;
    try { d = (await rete.scarica(base + s)).json(); } catch { continue; }
    const h = d.hourly;
    if (!h?.temperature_2m?.some((v) => v != null)) continue;
    return { fuso: d.timezone, ore: h.time.map((t, i) => ({ ora: +t.slice(11, 13), gradi: h.temperature_2m[i], pioggia: h.precipitation[i] ?? 0, nuvole: h.cloud_cover[i] ?? 0, cielo: CIELO[h.weather_code[i]] || 'tempo non indicato', vento: h.wind_speed_10m[i] ?? 0, neve: h.snow_depth?.[i] ?? 0 })).filter((o) => o.gradi != null) };
  }
  throw new ErroreRete('Nessun dato meteo per questa data.');
}
export async function fuso(lat, lon) {
  return (await rete.scarica('https://api.open-meteo.com/v1/forecast?' + q({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), timezone: 'auto', current: 'temperature_2m' }))).json().timezone || 'UTC';
}
export async function overpass(ql) {
  let ultimo;
  for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    let d;
    try { d = (await rete.scarica(url, { corpo: new URLSearchParams({ data: ql }), attesa: 70 })).json(); } catch (e) { ultimo = e; if (e.stato === 400) throw new ErroreRete('Overpass non capisce questa richiesta.'); continue; }
    if (/timed out|out of memory/.test(d.remark || '')) throw new ErroreRete('Zona troppo grande: ingrandisci la mappa e riprova.');
    return d.elements.filter((x) => x.lat || x.center).map((x) => ({ lat: x.lat ?? x.center.lat, lon: x.lon ?? x.center.lon, tipo: x.type, id: x.id, nome: x.tags?.name || '', tag: x.tags || {} }));
  }
  throw ultimo;
}
