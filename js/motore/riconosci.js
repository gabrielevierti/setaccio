// Capisce che cosa ha scritto la persona: dominio, IP, partita IVA, coordinate, codice, azienda.
let suffissi = null;
const ascii = (d) => { try { return new URL('http://' + d).hostname; } catch { return d; } };
export function leggiSuffissi(testo) {
  suffissi = new Set();
  for (let r of testo.split('\n')) {
    r = r.trim();
    if (!r || r.startsWith('//')) continue;
    suffissi.add(r);
    if (/[^\x00-\x7f]/.test(r)) suffissi.add(r.startsWith('*.') ? '*.' + ascii(r.slice(2)) : ascii(r));
  }
}
export async function preparaSuffissi(url) { if (!suffissi) leggiSuffissi(await (await fetch(url)).text()); }

export function dominioRegistrabile(host) {
  const p = host.toLowerCase().replace(/^\.+|\.+$/g, '').split('.');
  for (let i = 0; i < p.length; i++) {
    const coda = p.slice(i).join('.');
    if (suffissi.has('!' + coda)) return coda;
    if (suffissi.has(coda) || (i + 1 < p.length && suffissi.has('*.' + p.slice(i + 1).join('.')))) return i ? p.slice(i - 1).join('.') : null;
  }
  return null;
}
export function pivaValida(n) {
  if (!/^\d{11}$/.test(n) || /^0+$/.test(n)) return false;
  let tot = 0;
  for (let i = 0; i < 10; i++) { let v = +n[i]; if (i % 2) { v *= 2; if (v > 9) v -= 9; } tot += v; }
  return (10 - tot % 10) % 10 === +n[10];
}
export const CODICI = [['UA-\\d{4,10}(?:-\\d{1,4})?', 'Google Analytics'], ['G-[A-Z0-9]{8,12}', 'Google Analytics 4'], ['GTM-[A-Z0-9]{4,9}', 'Google Tag Manager'], ['AW-\\d{8,12}', 'Google Ads'], ['(?:ca-)?pub-\\d{16}', 'Google AdSense']];
const PAESI_IVA = 'AT BE BG CY CZ DE DK EE EL ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK XI'.split(' ');

function gradi(t) {
  const m = [...t.matchAll(/(\d{1,3})\s*[°º]\s*(?:(\d{1,2})\s*['′’]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|″|”|'')\s*)?([NSEWO])/gi)];
  if (m.length !== 2) return null;
  const f = {};
  for (const [, g, p, s, d0] of m) {
    const v = +g + (+p || 0) / 60 + parseFloat((s || '0').replace(',', '.')) / 3600, d = d0.toUpperCase().replace('O', 'W');
    f['NS'.includes(d) ? 'lat' : 'lon'] = 'SW'.includes(d) ? -v : v;
  }
  return 'lat' in f && 'lon' in f ? [f.lat, f.lon] : null;
}
export function coordinate(t) {
  let c = gradi(t), m;
  if (!c && /https?:\/\/|maps\./.test(t)) {
    let u = t; try { u = decodeURIComponent(t); } catch { /* resta com'è */ }
    m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(u) || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(u) || /[?&](?:q|ll|query|center|daddr)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(u) || /[#&]map=\d+(?:\.\d+)?\/(-?\d+\.\d+)\/(-?\d+\.\d+)/.exec(u);
    if (m) c = [+m[1], +m[2]];
  }
  if (!c) { m = /^\s*\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?\s*$/.exec(t); if (m && (m[1] + m[2]).includes('.')) c = [+m[1], +m[2]]; }
  return c && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180 ? c : null;
}
const IP4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
export function leggiIp(t) {
  if (IP4.test(t)) return t.split('.').map(Number).join('.');
  if (t.includes(':') && /^[0-9a-f:.]+$/i.test(t)) { try { return new URL(`http://[${t}]/`).hostname.slice(1, -1); } catch { /* non è un IPv6 */ } }
  return null;
}
export function ipPrivato(ip) {
  if (ip.includes(':')) return /^(::1?$|f[cd]|fe[89ab]|ff|2001:db8:|::ffff:)/i.test(ip);
  const [a, b, c] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113);
}
export function inverso(ip) {
  if (!ip.includes(':')) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const [a, b = ''] = ip.split('::'), s = a ? a.split(':') : [], d = b ? b.split(':') : [];
  const pieno = ip.includes('::') ? [...s, ...Array(8 - s.length - d.length).fill('0'), ...d] : s;
  return pieno.map((x) => x.padStart(4, '0')).join('').split('').reverse().join('.') + '.ip6.arpa';
}
export function nomeHost(t) {
  t = t.trim();
  let h;
  try { h = new URL(t.includes('://') ? t : 'http://' + t).hostname.replace(/\.$/, ''); } catch { return null; }
  return IP4.test(h) || h.length > 253 || !/^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(h) ? null : h;
}
export function riconosci(testo) {
  const t = (testo || '').normalize('NFC').trim().replace(/^["'<]+|["'>]+$/g, '');
  if (!t) return { tipo: 'vuoto', valore: '' };
  const c = coordinate(t);
  if (c) return { tipo: 'luogo', valore: c.map((v) => v.toFixed(6)).join(', '), lat: c[0], lon: c[1] };
  const ip = leggiIp(t.replace(/^https?:\/\//, '').replace(/^\[|[\]/]+$/g, ''));
  if (ip) return { tipo: 'ip', valore: ip, ...(ipPrivato(ip) && { privato: true }) };
  const compatto = t.replace(/[\s.\-]/g, '').toUpperCase();
  let m = /^(?:PIVA)?:?(?:IT)?(\d{11})$/.exec(compatto);
  if (m) return { tipo: 'iva', valore: 'IT' + m[1], controllo: pivaValida(m[1]) };
  m = /^([A-Z]{2})([0-9A-Z+*]{8,12})$/.exec(compatto);
  if (m && PAESI_IVA.includes(m[1]) && /\d{5}/.test(m[2]) && !t.includes(' ')) return { tipo: 'iva', valore: compatto, controllo: null };
  for (const [s, nome] of CODICI) if (new RegExp(`^(?:${s})$`, 'i').test(t)) return { tipo: 'codice', valore: /^(ca-|pub-)/i.test(t) ? t : t.toUpperCase(), nome };
  const reg = (h) => h && dominioRegistrabile(h);
  m = /^[^@\s]+@([^@\s]+)$/.exec(t);
  if (m) { const h = nomeHost(m[1]), d = reg(h); if (d) return { tipo: 'dominio', valore: d, host: h, daEmail: true }; }
  if (!t.includes(' ')) { const h = nomeHost(t), d = reg(h); if (d) return { tipo: 'dominio', valore: d, host: h }; }
  return { tipo: 'azienda', valore: t.replace(/\s+/g, ' ') };
}
