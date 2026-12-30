// Una foto al setaccio: dati nascosti, scritte, codici, e poi dove può essere stata scattata, con le ragioni.
import { data, numero } from '../base.js';
import { leggi as segniDa, paesi as paesiDa } from '../indizi.js';
import { fotoCommons } from '../motore/enciclopedia.js';
import { estrai, nomiDaCercare } from '../motore/estrai.js';
import * as luoghi from '../motore/luoghi.js';
import { somiglianza } from '../motore/nomi.js';
import { impronta } from '../motore/rete.js';
import { riconosci } from '../motore/riconosci.js';
import { confronta, leggiTesto, luogoPronto, paesiGalleria, PESO_LUOGO, stimaLuogo, votaPunti } from '../occhio/occhio.js';
import { SCRITTURE } from '../occhio/modelli.js';
import { istante, sole, verso } from '../sole.js';

const NOMI_FILE = [
  [/^IMG-(\d{4})(\d\d)(\d\d)-WA\d+/i, 'WhatsApp per Android', 'il giorno in cui è stata ricevuta o inviata'], [/^WhatsApp Image (\d{4})-(\d\d)-(\d\d)/i, 'WhatsApp', 'il giorno in cui è stata scaricata'],
  [/^photo_(\d{4})-(\d\d)-(\d\d)/i, 'Telegram', 'il giorno in cui è stata salvata'], [/^signal-(\d{4})-(\d\d)-(\d\d)/i, 'Signal', 'il giorno in cui è stata salvata'],
  [/^PXL_(\d{4})(\d\d)(\d\d)_/i, 'un telefono Google Pixel', 'il giorno dello scatto, in ora UTC'], [/^(?:Screenshot|Schermata|Istantanea)[ _-]*(\d{4})-?(\d\d)-?(\d\d)/i, 'uno screenshot', 'il giorno della cattura'],
  [/^(\d{4})(\d\d)(\d\d)_\d{6}/, 'un telefono Android', 'il giorno dello scatto'], [/^FB_IMG_/i, 'Facebook'], [/^\d+_\d+_\d+_n\.jpe?g$/i, 'Facebook o Instagram'],
];
export function dalNome(n) {
  for (const [r, chi, che] of NOMI_FILE) {
    const m = r.exec(n);
    if (!m) continue;
    if (!m[1]) return { chi };
    if (+m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) return { chi, che, giorno: `${m[1]}-${m[2]}-${m[3]}` };
  }
  return null;
}
const RITOCCO = /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|affinity|pixelmator|vsco|meitu|remini/i;
export const eFoto = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|tiff?|avif|bmp)$/i.test(f.name);

export function tela(b, lato, q = { x: 0, y: 0, w: 1, h: 1 }) {
  const k = Math.min(1, lato / Math.max(q.w * b.width, q.h * b.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(q.w * b.width * k)); c.height = Math.max(1, Math.round(q.h * b.height * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, q.x * b.width, q.y * b.height, q.w * b.width, q.h * b.height, 0, 0, c.width, c.height);
  return c;
}
async function apri(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* forse HEIC: fuori da Safari serve un decodificatore */ }
  const { heicTo } = await import('../../vendor/heic/heic-to.js');
  return heicTo({ blob: file, type: 'bitmap' });
}

export async function esaminaFoto(x) {
  const { file } = x.cosa, byte = await file.arrayBuffer();
  x.fatto('file', 'Impronta SHA-256', await impronta(byte), 'file');
  let b = null;
  try { b = await apri(file); } catch { x.nota('attenzione', 'Il browser non sa mostrare questa immagine: leggo solo i dati del file.', 'file'); }
  if (b) {
    x.bitmap = b;
    x.foto = { nome: file.name, anteprima: tela(b, 1100).toDataURL('image/jpeg', 0.85), piccola: tela(b, 220).toDataURL('image/jpeg', 0.75), w: b.width, h: b.height };
    x.evento({ t: 'foto' });
    x.fatto('file', 'Dimensioni', `${b.width} × ${b.height}`, 'file', null, file.size < 1e5 ? `${numero(file.size / 1e3)} kB` : `${numero(file.size / 1e6, 1)} MB`);
  }
  let e = {};
  const leggiDati = (d) => window.exifr.parse(d, { tiff: true, exif: true, gps: true, iptc: true, xmp: true, icc: false, reviveValues: false, translateValues: true });
  try { e = await leggiDati(byte) || {}; } catch { /* nessun dato leggibile */ }
  if (!e.Make && !Number.isFinite(e.latitude)) try {  // nei file HEIC i dati a volte stanno dove la libreria non li cerca
    const b = new Uint8Array(byte), t = /ftyp(?:heic|heix|mif1|msf1|avif)/.test(new TextDecoder('latin1').decode(b.subarray(0, 40)));
    for (let i = 0; t && i < b.length - 8; i++) if ((b[i] === 0x4d && b[i + 1] === 0x4d && !b[i + 2] && b[i + 3] === 0x2a) || (b[i] === 0x49 && b[i + 1] === 0x49 && b[i + 2] === 0x2a && !b[i + 3])) { const r = await leggiDati(byte.slice(i, Math.min(b.length, i + 2e5))).catch(() => null); if (r?.Make || Number.isFinite(r?.latitude)) { e = r; break; } }
  } catch { /* nessun dato leggibile */ }
  const s = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(e.DateTimeOriginal || e.CreateDate || ''), scatto = s && { giorno: `${s[1]}-${s[2]}-${s[3]}`, ora: +s[4], minuti: +s[4] * 60 + +s[5] };
  if (scatto) { x.scatto = scatto; x.fatto('file', 'Scattata il', `${data(scatto.giorno)}, ${s[4]}:${s[5]}`, 'file', null, e.OffsetTimeOriginal ? `fuso ${e.OffsetTimeOriginal}` : 'ora della macchina, il fuso non è scritto'); x.quando(scatto.giorno, 'Foto scattata'); }
  x.fatto('file', 'Macchina', [e.Make, e.Model].filter(Boolean).join(' ').replace(/^(\S+) \1/i, '$1'), 'file', null, typeof e.LensModel === 'string' ? e.LensModel : '');
  x.fatto('file', 'Programma', String(e.Software || e.CreatorTool || ''), 'file', null, /apple/i.test(e.Make || '') && /^\d+(\.\d+)*$/.test(e.Software || '') ? 'versione di iOS' : '');
  x.fatto('file', 'Autore indicato', typeof e.Artist === 'string' ? e.Artist : '', 'file'); x.fatto('file', 'Descrizione', [e.ImageDescription, e.Caption, e.description].map((d) => (typeof d === 'object' ? d?.value : d)).find((d) => typeof d === 'string' && d.trim()) || '', 'file');
  const dn = dalNome(file.name), gps = Number.isFinite(e.latitude) && Number.isFinite(e.longitude) && (e.latitude || e.longitude) ? [e.latitude, e.longitude] : x.cosa.gps || null;
  if (dn) { x.nota('info', dn.giorno ? `Dal nome sembra arrivare da ${dn.chi}: ${data(dn.giorno)} è ${dn.che}.` : `Dal nome sembra arrivare da ${dn.chi}.`, 'file'); if (dn.giorno && !scatto) x.quando(dn.giorno, 'Data nel nome della foto'); }
  if (!e.Make && !scatto && !gps && !x.cosa.fotogramma) x.nota('info', 'Nessun dato di scatto: WhatsApp, Instagram e gli altri social li cancellano. Se puoi, fatti mandare il file originale come documento.', 'file');
  if (RITOCCO.test(e.Software || '') || RITOCCO.test(e.CreatorTool || '')) x.nota('attenzione', `È passata da ${e.Software || e.CreatorTool}: può essere stata ritoccata.`, 'file');
  if (e.ModifyDate && s && String(e.ModifyDate).slice(0, 16) !== s[0].slice(0, 16) && !/^\d+(\.\d+)*$/.test(e.Software || '')) x.nota('info', `Il file dice di essere stato modificato il ${String(e.ModifyDate).replace(/^(\d+):(\d+):(\d+)/, '$3/$2/$1')}, dopo lo scatto.`, 'file');
  const grezzo = new TextDecoder('latin1').decode(byte.slice(0, 3e6));
  if (/trainedAlgorithmicMedia/i.test(grezzo)) x.nota('attenzione', 'I dati del file dichiarano un\'immagine creata con l\'intelligenza artificiale.', 'file');
  else if (/c2pa/.test(grezzo)) x.nota('info', 'Contiene credenziali C2PA, la firma di chi l\'ha creata: si leggono su contentcredentials.org/verify.', 'file');
  try {  // l'anteprima nascosta a volte mostra la foto prima del ritaglio
    const t = b && await window.exifr.thumbnail(byte), tb = t && await createImageBitmap(new Blob([t]));
    if (tb && Math.abs(tb.width / tb.height - b.width / b.height) > 0.04 && Math.abs(tb.height / tb.width - b.width / b.height) > 0.04) { x.nota('attenzione', 'L\'anteprima nascosta nel file ha proporzioni diverse dalla foto: probabilmente è stata ritagliata dopo.', 'file'); x.immagine({ src: tela(tb, 400).toDataURL('image/jpeg', 0.85), che: 'Anteprima nascosta nel file' }); }
  } catch { /* nessuna anteprima */ }

  if (gps) {
    const dir = Number(e.GPSImgDirection), f35 = Number(e.FocalLengthIn35mmFormat || e.FocalLengthIn35mmFilm) || 0;
    x.gps = { lat: gps[0], lon: gps[1], direzione: Number.isFinite(dir) ? dir : null, focale: f35, verticale: b ? b.height > b.width : false };
    x.punto({ ...x.gps, tipo: 'foto', nome: file.name, principale: true });
    if (Number.isFinite(dir)) x.fatto('luogo', 'La macchina guardava', `verso ${verso(dir)} (${Math.round(dir)}°)`, 'file', null, f35 ? `obiettivo da ${f35} mm` : '');
    x.trova('luogo', gps.map((v) => v.toFixed(6)).join(', '), '');
    if (scatto) x.lancia('meteo', cielo, gps);
  }
  if (b) x.lancia('testo', scritte, '');
  return 'ok';
}
async function cielo(x, [lat, lon]) {
  const { giorno, minuti, ora } = x.scatto, m = await luoghi.meteo(lat, lon, giorno, x), o = m.ore.find((v) => v.ora === ora), s = sole(istante(giorno, minuti, m.fuso), lat, lon);
  x.fuso = m.fuso;
  if (o) x.fatto('luogo', 'Meteo a quell\'ora', `${o.cielo}, ${numero(o.gradi)} °C`, 'meteo', null, `nuvole ${o.nuvole}%, pioggia ${numero(o.pioggia, 1)} mm`);
  x.fatto('luogo', 'Sole a quell\'ora', s.vista > 0 ? `alto ${numero(s.vista)}°, verso ${verso(s.az)}` : 'sotto l\'orizzonte', 'calcolo', null, s.vista > 0 ? `le ombre cadono verso ${verso(s.az + 180)}` : '');
  if (s.vista < -4) x.nota('attenzione', 'All\'ora scritta nel file lì era buio. Se nella foto è giorno, l\'ora o il luogo sono sbagliati.', 'calcolo');
  return 'ok';
}

// ------------------------------------------------ scritte e codici
let elencoPaesi;
const tuttiPaesi = async () => elencoPaesi ||= (await (await fetch(new URL('../../dati/paesi.json', import.meta.url))).json()).paesi;
export function registraTesto(x, testo, subito = 1) {  // quello che si legge diventa piste da seguire
  let n = 0;
  for (const v of estrai(testo).voci) {
    if (v.tipo === 'prefisso' || v.tipo === 'impronta') continue;
    if (v.tipo === 'indirizzo') { x.pista('indirizzo', v.valore, 'letto nella foto'); continue; }
    x.pista(v.tipo, v.valore, 'letto nella foto', v.tipo !== 'azienda' && n++ < subito);
  }
}
async function scritte(x) {
  const b = x.bitmap, avanza = (a) => x.evento({ t: 'avanza', fonte: 'testo', testo: a.fase === 'leggo' ? `leggo ${a.n} scritte su ${a.t}` : 'cerco le scritte' });
  let r = await leggiTesto(await createImageBitmap(b), {}, avanza);
  try { for (const c of await codici(b)) { x.fatto('testo', 'Codice QR', c, 'testo'); const k = riconosci(c); if (k.tipo === 'dominio' || k.tipo === 'luogo') x.pista(k.tipo, k.valore, 'dentro il codice QR', true); } } catch { /* nessun codice */ }
  x.scritte = r.filter((v) => v.lettura >= 0.6);
  x.dubbie = r.filter((v) => v.lettura < 0.6 && v.fiducia > 0.75 && v.w * v.h > 900);
  await finisciScritte(x);
  if (!x.gps) x.lancia('vista', stima, '');
  return x.scritte.length ? 'ok' : ['vuoto', 'Nessuna scritta leggibile.'];
}
async function finisciScritte(x) {
  const t = x.scritte.map((v) => v.testo).join('\n');
  x.testo = t; x.segni = segniDa(t);
  x.blocchi = x.blocchi.filter((k) => k.tipo !== 'scritte');
  if (x.scritte.length) x.blocco('scritte', x.scritte.map(({ testo, lettura, angoli }) => ({ testo, lettura: Math.round(lettura * 100) / 100, angoli: angoli.map((p) => [p[0] / x.bitmap.width, p[1] / x.bitmap.height]) })), 'testo');
  registraTesto(x, t);
}
async function codici(b) {
  if (window.BarcodeDetector) try { const v = await new BarcodeDetector({ formats: ['qr_code', 'ean_13', 'data_matrix', 'aztec', 'pdf417'] }).detect(b); if (v.length) return [...new Set(v.map((c) => c.rawValue))]; } catch { /* si prova l'altro modo */ }
  if (!window.jsQR) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/jsqr.js', import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); });
  for (const l of [1400, 700]) { const c = tela(b, l), d = c.getContext('2d').getImageData(0, 0, c.width, c.height), q = window.jsQR(d.data, c.width, c.height); if (q?.data) return [q.data]; }
  return [];
}

// ------------------------------------------------ dove può essere
export const VISTA = { get si() { try { return localStorage.getItem('setaccio.vista') === 'si'; } catch { return false; } }, set si(v) { try { localStorage.setItem('setaccio.vista', v ? 'si' : 'no'); } catch { /* vale per questa volta */ } } };
const avanzaVista = (x) => (a) => x.evento({ t: 'avanza', fonte: 'vista', parte: a.n && a.t ? a.n / a.t : null, testo: { scarico: `scarico il modello, ${Math.round(a.n / 1e6)} MB su ${Math.round(a.t / 1e6)}`, mappa: 'preparo i 100.000 luoghi di confronto, solo la prima volta', guardo: 'guardo la foto' }[a.fase] || '' });
async function pesi(x) {  // le scritte spostano le probabilità dei paesi: un prefisso o un dominio contano molto, una parola meno
  const F = x.filtri || {}, stretto = F.guida || F.emisfero || F.regione, segni = F.parole ? [...(x.segni || []), ...segniDa(F.parole)] : x.segni || [];
  if (!segni.length && !stretto) return null;
  const el = await paesiGalleria(), p = paesiDa(await tuttiPaesi(), segni, F), max = p[0]?.voto || 0, w = new Float32Array(256).fill(stretto ? 0 : 1);
  if (stretto) for (const c of paesiDa(await tuttiPaesi(), [], F)) { const i = el.indexOf(c.c); if (i >= 0) w[i] = 1; }
  if (!max) return stretto ? w : null;
  for (const c of p) { const i = el.indexOf(c.c); if (i >= 0) w[i] *= 1 + (max >= 5 ? 40 : max >= 3 ? 12 : 5) * (c.voto / max) ** 2; }
  x.paesiScritte = p.slice(0, 5).map((c) => ({ nome: c.n, codice: c.c, si: c.si }));
  return w;
}
export async function stima(x) {
  if (!x.chiave_) x.chiave_ = `${Date.now()}-${Math.random()}`;
  if (!VISTA.si && !(await luogoPronto())) { const w = await pesi(x); x.serveModello = PESO_LUOGO; x.evento({ t: 'modello' }); if (w) await nomiSullaMappa(x, null); return ['prepara', `Serve un modello da ${PESO_LUOGO} MB, da scaricare una volta sola.`]; }
  x.serveModello = 0; x.evento({ t: 'modello' });
  const avanza = avanzaVista(x), w = await pesi(x);
  x.ipotesi = []; x.blocchi = x.blocchi.filter((b) => b.tipo !== 'simili');
  let r = await stimaLuogo(x.chiave_, await createImageBitmap(x.bitmap), w, avanza);
  const el = await paesiGalleria(), quali = await tuttiPaesi(), paese = (i) => quali.find((p) => p.c === el[i]);
  // Scritte che non ho saputo leggere: se i paesi più probabili usano un altro alfabeto, riprovo con quello.
  if (x.dubbie?.length >= 2 || (x.dubbie?.length && !x.scritte.length)) {
    const cima = r.paesi.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]).slice(0, 4), lingue = new Set(cima.filter(([p]) => p > 0.08).flatMap(([, i]) => paese(i)?.l || [])), s = Object.entries(SCRITTURE).find(([, l]) => l.some((k) => lingue.has(k)))?.[0];
    if (s) try { const n = (await leggiTesto(await createImageBitmap(x.bitmap), { scrittura: s, riquadri: x.dubbie.map(({ cx, cy, w: a, h, ang, fiducia }) => ({ cx, cy, w: a, h, ang, fiducia })) })).filter((v) => v.lettura > 0.7); if (n.length) { x.scritte.push(...n); x.dubbie = []; await finisciScritte(x); r = await stimaLuogo(x.chiave_, null, await pesi(x), avanza); } } catch { /* resta la prima lettura */ }
  }
  x.calore = r.calore; x.evento({ t: 'calore' });
  x.ipotesi = r.zone.filter((z, i) => !i || z.peso >= 0.02).slice(0, 5).map((z, i) => ({ id: `zona-${i}`, lat: z.lat, lon: z.lon, peso: z.peso, zona: true, paese: paese(z.paese)?.n || '', codice: el[z.paese], nome: paese(z.paese)?.n || '', perche: ['aspetto della foto', ...((x.paesiScritte || []).find((p) => p.codice === el[z.paese])?.si || []).slice(0, 2)] }));
  x.paesiProbabili = r.paesi.map((p, i) => ({ peso: p, codice: el[i], nome: paese(i)?.n || el[i] })).filter((p) => p.nome && p.peso > 0.01).sort((a, b) => b.peso - a.peso).slice(0, 6);
  ordinaIpotesi(x);
  x.parlato.add('vista');
  await nomiSullaMappa(x, r);
  for (const z of x.ipotesi.filter((i) => i.zona).slice(0, 4)) { try { const a = await luoghi.indirizzo(z.lat, z.lon, { zoom: 10 }); z.nome = [a.citta, a.paese].filter(Boolean).join(', ') || z.nome; } catch { /* resta il paese */ } ordinaIpotesi(x); }
  // Due zone con lo stesso nome sono la stessa città: si sommano.
  x.ipotesi = x.ipotesi.filter((z, i, v) => { const p = z.zona && v.findIndex((q) => q.zona && q.nome === z.nome); if (p === false || p === i) return true; v[p].peso += z.peso; return false; });
  ordinaIpotesi(x);
  await somiglianti(x);
  return 'ok';
}
function ordinaIpotesi(x) {
  x.ipotesi.sort((a, b) => (b.forza || 0) - (a.forza || 0) || b.peso - a.peso);
  const m = x.ipotesi[0];
  if (m) x.riassunto = m.forza >= 3 ? `Molto probabile: ${m.nome}.` : m.forza >= 2 ? `Probabile: ${m.nome}.` : m.peso >= 0.5 ? `Dall'aspetto sembra ${m.nome}.` : `Luogo incerto: l'ipotesi migliore è ${m.nome}.`;
  x.evento({ t: 'ipotesi' });
}
const metri = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
// Le insegne e le vie lette si cercano sulla mappa. Due scritte che cadono nello stesso punto valgono più di tutto.
async function nomiSullaMappa(x, r) {
  const nomi = nomiDaCercare(x.scritte).slice(0, 5);
  if (!nomi.length) return;
  const prob = r ? r.paesi.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]) : [], el = r ? await paesiGalleria() : [], sicuri = (x.segni || []).some((s) => s.peso >= 5) ? x.paesiScritte.slice(0, 2).map((p) => p.codice) : [];
  const dove = sicuri.length ? sicuri : r ? prob.filter(([p]) => p > 0.05).slice(0, 4).map(([, i]) => el[i]) : (x.paesiScritte || []).slice(0, 3).map((p) => p.codice), trovati = [];
  if (!dove.length) return;
  for (const n of nomi) {
    x.evento({ t: 'avanza', fonte: 'vista', testo: `cerco «${n.testo}» sulla mappa` });
    let v; try { v = await luoghi.cercaLuogo(n.testo, { paesi: dove, limite: 30, x }); } catch { continue; }
    v = v.filter((p) => p.rango >= 16 && Math.max(somiglianza(n.testo, p.corto), n.testo.toLowerCase().includes(p.corto.toLowerCase()) && p.corto.length > 5 ? 0.9 : 0) >= 0.72);
    trovati.push({ n, v });
  }
  const forti = [];
  for (const [i, a] of trovati.entries()) for (const p of a.v) {
    const con = trovati.filter((b, j) => j !== i && b.v.some((q) => metri(p, q) < 700)).map((b) => b.n.testo);
    if (con.length && !forti.some((f) => metri(f, p) < 900)) forti.push({ ...p, con: [a.n.testo, ...con] });
  }
  let voti = [];
  const soli = forti.length ? [] : trovati.filter((t) => t.v.length && t.v.length <= 12).flatMap((t) => t.v.map((p) => ({ ...p, con: [t.n.testo], quanti: t.v.length }))), tutti = [...forti, ...soli].slice(0, 40);
  if (r && tutti.length) try { voti = await votaPunti(x.chiave_, tutti.map((p) => [p.lat, p.lon])); } catch { /* restano senza voto */ }
  const scelti = tutti.map((p, i) => ({ ...p, voto: voti[i] ?? 0.5 })).sort((a, b) => b.con.length - a.con.length || b.voto - a.voto);
  for (const p of scelti.slice(0, forti.length ? 3 : 2)) {
    const forza = p.con.length >= 2 ? (p.voto > 0.6 || !r ? 3 : 2.5) : p.quanti === 1 && p.voto > 0.8 ? 2 : 1;
    (x.ipotesi ||= []).push({ id: `nome-${p.lat.toFixed(5)}`, lat: p.lat, lon: p.lon, peso: 0, forza, nome: [p.corto, p.citta || p.stato].filter(Boolean).join(', '), paese: p.stato, codice: p.paese, perche: [`${p.con.length > 1 ? 'qui vicino ci sono' : 'qui c\'è'} ${p.con.map((c) => `«${c}»`).join(' e ')}`, ...(p.voto > 0.9 && r ? ['anche l\'aspetto torna'] : r && p.voto < 0.4 ? ['l\'aspetto però somiglia ad altri posti'] : []), ...(p.quanti > 1 ? [`ma ce ne sono almeno ${p.quanti} con lo stesso nome`] : [])] });
  }
  if (x.ipotesi?.length) ordinaIpotesi(x);
}
// Le foto con posizione scattate lì intorno, confrontate una per una con la nostra.
async function somiglianti(x) {
  const viste = [];
  for (const [n, z] of x.ipotesi.slice(0, 3).entries()) {
    let v; try { v = await fotoCommons(z.lat, z.lon, z.zona ? 9000 : 700, 50, null); } catch { continue; }
    const passo = Math.max(1, Math.floor(v.length / 14)); v = v.filter((_, i) => i % passo === 0).slice(0, 14);
    for (const [i, f] of v.entries()) {
      x.evento({ t: 'avanza', fonte: 'commons', parte: i / v.length, testo: `confronto con le foto della zona ${n + 1}: ${i + 1} su ${v.length}` });
      try { const b = await createImageBitmap(await (await fetch(f.grande)).blob()); viste.push({ ...f, simile: await confronta(x.chiave_, b), zona: z.nome }); } catch { /* una foto in meno */ }
    }
  }
  if (!viste.length) return;
  viste.sort((a, b) => b.simile - a.simile);
  x.blocco('simili', viste.slice(0, 6).map((v) => ({ ...v, simile: Math.round(v.simile * 100) / 100 })), 'commons');
  const m = viste[0], altra = viste.find((v) => metri(v, m) > 400);
  if (m.simile >= SOGLIA.quasi && m.simile - (altra?.simile ?? 0) > 0.03) { x.ipotesi.push({ id: 'simile', lat: m.lat, lon: m.lon, peso: 0, forza: m.simile >= SOGLIA.certa ? 2 : 1, nome: `${m.nome.slice(0, 60)}`, paese: '', perche: [`somiglia molto a una foto scattata qui${m.quando ? ` (${m.quando})` : ''}`] }); ordinaIpotesi(x); }
  x.stato('commons', 'ok', `${viste.length} foto confrontate`, '', 0);
}
// Prudenti di proposito: due piazze diverse possono somigliarsi molto. Da sola, una foto simile non arriva mai a «molto probabile».
export const SOGLIA = { quasi: 0.88, certa: 0.95 };
