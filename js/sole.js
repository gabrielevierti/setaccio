// Posizione del sole (formule NOAA) e ricerche al contrario: dall'ombra all'ora e alla data.
const R = Math.PI / 180;
const giro = (x) => ((x % 360) + 360) % 360;

export function sole(ms, lat, lon) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = giro(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * R);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R);
  const dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R));
  const y = Math.tan(eps / 2 * R) ** 2;
  const eq = 4 / R * (y * Math.sin(2 * L0 * R) - 2 * e * Math.sin(M * R) + 4 * e * y * Math.sin(M * R) * Math.cos(2 * L0 * R)
    - 0.5 * y * y * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * M * R));
  const minuti = (ms / 60000) % 1440;
  const H = giro(minuti / 4 + eq / 4 + lon - 180 + 180) - 180;
  const h = H * R, f = lat * R;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h));
  const az = giro(Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / R + 180);
  const a = alt / R;
  const rifr = a > 85 ? 0 : a > -0.575 ? (1.02 / Math.tan((a + 10.3 / (a + 5.11)) * R)) / 60 : 0;
  return { alt: a, vista: a + rifr, az };
}

// Ora locale di un fuso (es. Europe/Rome) in millisecondi UTC, ora legale compresa.
const cacheF = {};
function pezzi(ms, tz) {
  const f = cacheF[tz] ||= new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = {};
  for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return p;
}
export function istante(giorno, minuti, tz) {
  const [a, m, g] = giorno.split('-').map(Number);
  const muro = Date.UTC(a, m - 1, g, 0, minuti);
  let ms = muro;
  for (let i = 0; i < 3; i++) {
    const p = pezzi(ms, tz);
    ms += muro - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return ms;
}
export function orario(ms, tz) {
  const p = pezzi(Math.round(ms / 60000) * 60000, tz);
  return String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
}

const diff = (a, b) => ((a - b + 540) % 360) - 180;
function zero(f, a, b) {
  let fa = f(a);
  for (let i = 0; i < 30; i++) {
    const m = (a + b) / 2, fm = f(m);
    if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}
function incroci(f, da, a, passo) {
  const r = [];
  let t = da, v = f(t);
  while (t < a) {
    const u = Math.min(t + passo, a), w = f(u);
    if ((v < 0) !== (w < 0) && Math.abs(v - w) < 90) r.push(zero(f, t, u));
    t = u; v = w;
  }
  return r;
}

export function giornata(giorno, lat, lon, tz) {
  const da = istante(giorno, 0, tz), a = da + 86400000, alt = (t) => sole(t, lat, lon).alt;
  const orizzonte = incroci((t) => alt(t) + 0.833, da, a, 300000);
  let mez = da;
  for (let t = da; t <= a; t += 300000) if (alt(t) > alt(mez)) mez = t;
  for (let p = 120000; p > 500; p /= 2) for (const s of [-p, p]) if (alt(mez + s) > alt(mez)) mez += s;
  return { alba: orizzonte.find((t) => alt(t + 60000) > alt(t)) ?? null, tramonto: orizzonte.find((t) => alt(t + 60000) < alt(t)) ?? null,
    culmine: mez, massima: alt(mez), da, a };
}

// Direzione dell'ombra (gradi da nord) in quel giorno: a che ora cadeva così?
export function orePerDirezione(giorno, lat, lon, tz, ombra) {
  const g = giornata(giorno, lat, lon, tz), az = giro(ombra + 180);
  return incroci((t) => diff(sole(t, lat, lon).az, az), g.da, g.a, 120000).filter((t) => sole(t, lat, lon).alt > 0);
}
// Altezza dell'oggetto divisa per la lunghezza dell'ombra: a che ore?
export function orePerAltezza(giorno, lat, lon, tz, rapporto) {
  const g = giornata(giorno, lat, lon, tz), alt = Math.atan(rapporto) / R;
  return incroci((t) => sole(t, lat, lon).vista - alt, g.da, g.a, 120000);
}
// Data sconosciuta: tutti i giorni dell'anno in cui direzione e lunghezza tornano insieme.
export function giorniPossibili(anno, lat, lon, tz, ombra, rapporto, tolleranza = 2) {
  const alt = Math.atan(rapporto) / R, trovati = [];
  for (let d = new Date(Date.UTC(anno, 0, 1)); d.getUTCFullYear() === anno; d.setUTCDate(d.getUTCDate() + 1)) {
    const giorno = d.toISOString().slice(0, 10);
    for (const t of orePerDirezione(giorno, lat, lon, tz, ombra)) {
      const s = Math.abs(sole(t, lat, lon).vista - alt);
      if (s <= tolleranza) trovati.push({ giorno, t, scarto: s });
    }
  }
  const gruppi = [];
  for (const x of trovati) {
    const u = gruppi.at(-1);
    if (u && Date.parse(x.giorno) - Date.parse(u.al) <= 86400000 && Math.abs((x.t - u.tu) - 86400000) < 5400000) {
      u.al = x.giorno; u.tu = x.t;
      if (x.scarto < u.scarto) Object.assign(u, { meglio: x.giorno, t: x.t, scarto: x.scarto });
    } else gruppi.push({ dal: x.giorno, al: x.giorno, tu: x.t, meglio: x.giorno, t: x.t, scarto: x.scarto });
  }
  return gruppi;
}

export function rotta(a, b) {  // direzione e distanza da un punto all'altro
  const f1 = a.lat * R, f2 = b.lat * R, dl = (b.lng - a.lng) * R;
  const az = giro(Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl)) / R);
  const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return { az, metri: 12742000 * Math.asin(Math.sqrt(h)) };
}
export function sposta(p, az, metri) {
  const d = metri / 6371000, f = p.lat * R, l = p.lng * R, a = az * R;
  const f2 = Math.asin(Math.sin(f) * Math.cos(d) + Math.cos(f) * Math.sin(d) * Math.cos(a));
  return { lat: f2 / R, lng: (l + Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(f), Math.cos(d) - Math.sin(f) * Math.sin(f2))) / R };
}
export const PUNTI = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest'];
export const verso = (az) => PUNTI[Math.round(giro(az) / 45) % 8];
