// Indirizzi, edifici, meteo, dintorni, storico del satellite: direttamente dai servizi aperti.
import { ErroreRete, Rete } from './rete.js';
const rete = new Rete(null);
let ultima = 0, fila = Promise.resolve();
const q = (o) => new URLSearchParams(o).toString();
const leggi = async (x, fonte, url, o) => (await (x ? x.scarica(fonte, url, o) : rete.scarica(url, o))).json();
function nominatim(dove, o, x) {  // regola di Nominatim: al massimo una richiesta al secondo
  const mia = fila.then(async () => { const w = 1100 - (Date.now() - ultima); if (w > 0) await new Promise((r) => setTimeout(r, w)); ultima = Date.now(); });
  fila = mia;
  return mia.then(() => leggi(x, 'mappa', `https://nominatim.openstreetmap.org/${dove}?${q({ ...o, format: 'jsonv2', 'accept-language': 'it' })}`));
}
const citta = (a = {}) => a.city || a.town || a.village || a.municipality || a.county || a.state || '';
export async function indirizzo(lat, lon, { zoom = 18, x } = {}) {
  const d = await nominatim('reverse', { lat: lat.toFixed(6), lon: lon.toFixed(6), zoom, addressdetails: 1 }, x), a = d.address || {};
  return { nome: d.display_name || 'Nessun indirizzo qui: mare o zona non mappata.', citta: citta(a), paese: a.country || '', codice: (a.country_code || '').toUpperCase(), breve: [d.name || [a.road, a.house_number].filter(Boolean).join(' '), citta(a)].filter(Boolean).join(', ') || a.country || '' };
}
export async function cercaLuogo(t, { paesi = [], limite = 6, x, riquadro } = {}) {
  return (await nominatim('search', { q: t, limit: limite, addressdetails: 1, ...(paesi.length && { countrycodes: paesi.join(',').toLowerCase() }), ...(riquadro && { viewbox: riquadro.join(','), bounded: 1 }) }, x)).map((r) => ({ nome: r.display_name, corto: r.name || r.display_name.split(',')[0], lat: +r.lat, lon: +r.lon, riquadro: r.boundingbox.map(Number), genere: r.category || r.class, tipo: r.type, peso: r.importance || 0, rango: r.place_rank || 30, citta: citta(r.address), paese: (r.address?.country_code || '').toUpperCase(), stato: r.address?.country || '' }));
}
const CIELO = { 0: 'sereno', 1: 'quasi sereno', 2: 'poco nuvoloso', 3: 'coperto', 45: 'nebbia', 48: 'nebbia', 51: 'pioviggine', 53: 'pioviggine', 55: 'pioviggine', 56: 'pioggia gelata', 57: 'pioggia gelata', 61: 'pioggia debole', 63: 'pioggia', 65: 'pioggia forte',
  66: 'pioggia gelata', 67: 'pioggia gelata', 71: 'neve debole', 73: 'neve', 75: 'neve forte', 77: 'nevischio', 80: 'rovesci', 81: 'rovesci', 82: 'rovesci forti', 85: 'rovesci di neve', 86: 'rovesci di neve', 95: 'temporale', 96: 'temporale con grandine', 99: 'temporale con grandine' };
export async function meteo(lat, lon, giorno, x) {
  const s = q({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), start_date: giorno, end_date: giorno, timezone: 'auto', hourly: 'temperature_2m,precipitation,cloud_cover,weather_code,wind_speed_10m,snow_depth' });
  for (const base of ['https://archive-api.open-meteo.com/v1/archive?', 'https://api.open-meteo.com/v1/forecast?']) {  // gli ultimi giorni non sono ancora in archivio
    let d;
    try { d = await leggi(x, 'meteo', base + s); } catch { continue; }
    const h = d.hourly;
    if (!h?.temperature_2m?.some((v) => v != null)) continue;
    return { fuso: d.timezone, ore: h.time.map((t, i) => ({ ora: +t.slice(11, 13), gradi: h.temperature_2m[i], pioggia: h.precipitation[i] ?? 0, nuvole: h.cloud_cover[i] ?? 0, cielo: CIELO[h.weather_code[i]] || 'tempo non indicato', vento: h.wind_speed_10m[i] ?? 0, neve: h.snow_depth?.[i] ?? 0 })).filter((o) => o.gradi != null) };
  }
  throw new ErroreRete('Nessun dato meteo per questa data.');
}
export async function fuso(lat, lon) {
  return (await leggi(null, '', 'https://api.open-meteo.com/v1/forecast?' + q({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), timezone: 'auto', current: 'temperature_2m' }))).timezone || 'UTC';
}
export async function quota(lat, lon, x) { return (await leggi(x, 'meteo', 'https://api.open-meteo.com/v1/elevation?' + q({ latitude: lat.toFixed(5), longitude: lon.toFixed(5) }))).elevation?.[0]; }
export async function posizioneIp(ip, x) {
  const l = (await leggi(x, 'geoip', 'https://stat.ripe.net/data/maxmind-geo-lite/data.json?resource=' + encodeURIComponent(ip))).data?.located_resources?.[0]?.locations?.[0];
  return l && Number.isFinite(l.latitude) ? { lat: l.latitude, lon: l.longitude, citta: l.city || '', paese: l.country || '' } : null;
}
export async function overpass(ql, x) {
  let ultimo;
  for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) {
    let d;
    try { d = await leggi(x, 'overpass', url, { corpo: new URLSearchParams({ data: ql }), attesa: 70 }); } catch (e) { ultimo = e; if (e.stato === 400) throw new ErroreRete('Overpass non capisce questa richiesta.'); continue; }
    if (/timed out|out of memory/.test(d.remark || '')) throw new ErroreRete('Zona troppo grande: ingrandisci la mappa e riprova.');
    return d.elements.filter((v) => v.lat || v.center).map((v) => ({ lat: v.lat ?? v.center.lat, lon: v.lon ?? v.center.lon, tipo: v.type, id: v.id, nome: v.tags?.name || '', tag: v.tags || {} }));
  }
  throw ultimo;
}

// ------------------------------------------------ che cosa c'è intorno
export const DINTORNI = [
  ['trasporti', 'Trasporti', { railway: ['station', 'halt', 'tram_stop', 'subway_entrance'], highway: ['bus_stop'], amenity: ['taxi', 'ferry_terminal'] }],
  ['telecamere', 'Telecamere segnate', { man_made: ['surveillance'] }],
  ['soccorso', 'Polizia e soccorso', { amenity: ['police', 'fire_station', 'hospital', 'clinic', 'pharmacy'] }],
  ['denaro', 'Banche e sportelli', { amenity: ['bank', 'atm', 'post_office'] }],
  ['mangiare', 'Bar e ristoranti', { amenity: ['bar', 'cafe', 'restaurant', 'fast_food', 'pub'] }],
  ['negozi', 'Supermercati e centri', { shop: ['supermarket', 'mall', 'department_store', 'convenience'] }],
  ['dormire', 'Alberghi', { tourism: ['hotel', 'hostel', 'guest_house', 'motel'] }],
  ['auto', 'Parcheggi e distributori', { amenity: ['parking', 'fuel', 'charging_station'] }],
  ['scuole', 'Scuole e università', { amenity: ['school', 'university', 'college', 'kindergarten'] }],
  ['simboli', 'Punti riconoscibili', { amenity: ['place_of_worship', 'fountain', 'townhall', 'theatre'], tourism: ['attraction', 'museum', 'artwork'], historic: ['monument', 'memorial', 'castle'], man_made: ['tower', 'chimney', 'water_tower', 'lighthouse'] }],
];
export async function dintorni(lat, lon, raggio, x) {
  const chiavi = {};
  for (const [, , t] of DINTORNI) for (const [k, v] of Object.entries(t)) (chiavi[k] ||= new Set()), v.forEach((y) => chiavi[k].add(y));
  const zona = `(around:${raggio},${lat.toFixed(6)},${lon.toFixed(6)})`, r = await overpass(`[out:json][timeout:40];(${Object.entries(chiavi).map(([k, v]) => `nwr["${k}"~"^(${[...v].join('|')})$"]${zona};`).join('')});out center tags 900;`, x);
  return DINTORNI.map(([id, nome, t]) => ({ id, nome, punti: r.filter((e) => Object.entries(t).some(([k, v]) => v.includes(e.tag[k]))).map((e) => ({ lat: e.lat, lon: e.lon, nome: e.nome || NOMI[e.tag.railway || e.tag.amenity || e.tag.man_made || e.tag.tourism || e.tag.highway || e.tag.shop || e.tag.historic] || nome, link: `https://www.openstreetmap.org/${e.tipo}/${e.id}`, verso: e.tag['camera:direction'] || e.tag.direction || '' })) })).filter((g) => g.punti.length);
}
const NOMI = { station: 'Stazione', halt: 'Fermata del treno', tram_stop: 'Fermata del tram', subway_entrance: 'Ingresso della metro', bus_stop: 'Fermata del bus', taxi: 'Taxi', surveillance: 'Telecamera', police: 'Polizia', fire_station: 'Vigili del fuoco', hospital: 'Ospedale', clinic: 'Ambulatorio', pharmacy: 'Farmacia', bank: 'Banca', atm: 'Bancomat', post_office: 'Ufficio postale', bar: 'Bar', cafe: 'Caffè', restaurant: 'Ristorante', fast_food: 'Fast food', pub: 'Pub',
  supermarket: 'Supermercato', mall: 'Centro commerciale', convenience: 'Alimentari', hotel: 'Albergo', hostel: 'Ostello', parking: 'Parcheggio', fuel: 'Distributore', charging_station: 'Ricarica elettrica', school: 'Scuola', university: 'Università', kindergarten: 'Asilo', place_of_worship: 'Luogo di culto', fountain: 'Fontana', townhall: 'Municipio', theatre: 'Teatro', attraction: 'Attrazione', museum: 'Museo', artwork: 'Opera d\'arte', monument: 'Monumento', memorial: 'Lapide o memoriale', castle: 'Castello', tower: 'Torre', chimney: 'Ciminiera', water_tower: 'Torre dell\'acqua', lighthouse: 'Faro' };
export const nomeTag = (t) => NOMI[t.amenity || t.tourism || t.shop || t.historic || t.man_made || t.railway || t.leisure || t.office] || '';
export async function edificio(lat, lon, x) {
  const z = (m) => `(around:${m},${lat.toFixed(6)},${lon.toFixed(6)})`;
  const r = await overpass(`[out:json][timeout:25];(way["building"]${z(4)};relation["building"]${z(4)};nwr["name"][~"^(amenity|shop|office|tourism|historic|leisure|craft|man_made)$"~"."]${z(18)};);out center tags 25;`, x);
  const d = (e) => Math.hypot(e.lat - lat, (e.lon - lon) * Math.cos(lat * Math.PI / 180));
  return { casa: r.filter((e) => e.tag.building).sort((a, b) => Boolean(b.nome) - Boolean(a.nome) || d(a) - d(b))[0] || null, dentro: r.filter((e) => e.nome).sort((a, b) => d(a) - d(b)).slice(0, 12) };
}

// ------------------------------------------------ il satellite negli anni (Esri Wayback)
let versioni;
const ANNO = /(\d{4})-(\d\d)-(\d\d)/;
export async function anniSatellite(lat, lon) {
  versioni ||= leggi(null, '', 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json').then((d) => Object.entries(d).map(([n, v]) => ({ n, quando: ANNO.exec(v.itemTitle)?.[0], url: v.itemURL })).filter((v) => v.quando && v.url).sort((a, b) => a.quando.localeCompare(b.quando))).catch((e) => { versioni = null; throw e; });
  const v = await versioni, perAnno = new Map();
  for (const y of v) perAnno.set(y.quando.slice(0, 4), y);  // l'ultima versione di ogni anno
  const z = 17, k = 2 ** z, col = Math.floor((lon + 180) / 360 * k), f = lat * Math.PI / 180, riga = Math.floor((1 - Math.asinh(Math.tan(f)) / Math.PI) / 2 * k), fuori = [];
  const pezzi = await Promise.all([...perAnno.values()].map(async (y) => { try { const r = await rete.scarica(y.url.replace('{level}', z).replace('{row}', riga).replace('{col}', col)); let s = 0; for (let i = 0; i < r.corpo.length; i++) s = (s * 31 + r.corpo[i]) | 0; return { ...y, segno: r.corpo.length + ':' + s }; } catch { return null; } }));
  for (const p of pezzi) if (p && p.segno !== fuori.at(-1)?.segno) fuori.push(p);  // se l'immagine non è cambiata, l'anno non serve
  return fuori.map(({ quando, url }) => ({ quando, url: url.replace('{level}', '{z}').replace('{row}', '{y}').replace('{col}', '{x}') }));
}

// ------------------------------------------------ lo stesso punto, scritto in altri modi
export function gradiMinuti(lat, lon) {
  const f = (v, a, b) => { const s = v < 0 ? b : a, x = Math.round(Math.abs(v) * 36000) / 10, g = Math.floor(x / 3600), m = Math.floor((x - g * 3600) / 60); return `${g}°${String(m).padStart(2, '0')}'${(x - g * 3600 - m * 60).toFixed(1).padStart(4, '0')}"${s}`; };
  return `${f(lat, 'N', 'S')} ${f(lon, 'E', 'W')}`;
}
export function plusCode(lat, lon) {
  const A = '23456789CFGHJMPQRVWX';
  let y = Math.min(179.999999, Math.max(0, lat + 90)), x = ((lon + 180) % 360 + 360) % 360, s = '', p = 20;
  for (let i = 0; i < 5; i++) { const a = Math.floor(y / p + 1e-9), b = Math.floor(x / p + 1e-9); s += A[a] + A[b]; y -= a * p; x -= b * p; p /= 20; if (i === 3) s += '+'; }
  return s;
}
export function mgrs(lat, lon) {  // coordinate militari, precisione un metro
  if (lat > 84 || lat < -80) return '';
  let z = Math.floor((lon + 180) / 6) + 1;
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
  if (lat >= 72 && lon >= 0 && lon < 42) z = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
  const R = Math.PI / 180, a = 6378137, e2 = 0.00669437999014, f = lat * R, l = (lon - (z * 6 - 183)) * R, n = a / Math.sqrt(1 - e2 * Math.sin(f) ** 2), t = Math.tan(f) ** 2, ep = e2 / (1 - e2), c = ep * Math.cos(f) ** 2, A = Math.cos(f) * l;
  const m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * f - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * f) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * f) - 35 * e2 ** 3 / 3072 * Math.sin(6 * f));
  const E = 0.9996 * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep) * A ** 5 / 120) + 500000;
  let N = 0.9996 * (m + n * Math.tan(f) * (A * A / 2 + (5 - t + 9 * c + 4 * c * c) * A ** 4 / 24 + (61 - 58 * t + t * t + 600 * c - 330 * ep) * A ** 6 / 720)); if (lat < 0) N += 1e7;
  const fascia = 'CDEFGHJKLMNPQRSTUVWXX'[Math.floor((lat + 80) / 8)], col = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'][(z - 1) % 3][Math.floor(E / 1e5) - 1], riga = (z % 2 ? 'ABCDEFGHJKLMNPQRSTUV' : 'FGHJKLMNPQRSTUVABCDE')[Math.floor(N / 1e5) % 20], due = (v) => String(Math.floor(v % 1e5)).padStart(5, '0');
  return `${z}${fascia} ${col}${riga} ${due(E)} ${due(N)}`;
}
