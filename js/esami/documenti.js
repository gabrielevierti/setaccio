// Apre i documenti senza mandarli a nessuno: testo, dati nascosti, immagini, tracciati, percorso delle email.
import { data } from '../base.js';
import { apriZip } from '../motore/zip.js';
import { coordinate, ipPrivato, leggiIp } from '../motore/riconosci.js';

const dec = new TextDecoder(), xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
const nodo = (d, n) => d.getElementsByTagNameNS('*', n)[0]?.textContent?.trim() || '';
const dataIso = (t) => { const d = new Date(t); return t && !Number.isNaN(+d) ? d.toISOString().slice(0, 10) : ''; };
const quando = (t) => { const d = new Date(t); return t && !Number.isNaN(+d) ? `${data(dataIso(t))} alle ${d.toISOString().slice(11, 16)} UTC` : ''; };
const nuovo = (che) => ({ che, testo: '', fatti: [], tempi: [], note: [], immagini: [], punti: [], tracce: [], ip: [] });
const F = (r, k, v, n = '') => v && r.fatti.push([k, v, n]);

export const TIPI = [
  [/\.pdf$/i, /pdf/, pdf], [/\.(docx|docm|xlsx|xlsm|pptx|odt|ods|odp)$/i, /officedocument|opendocument/, ufficio], [/\.eml$/i, /message\/rfc822/, email],
  [/\.(gpx|kml|kmz|geojson)$/i, /gpx|kml|geo\+json/, tracciato], [/\.(txt|md|csv|tsv|json|log|html?|xml|rtf|vcf|ics)$/i, /^text\/|json|xml/, testo],
];
export const eDocumento = (f) => TIPI.some(([n, t]) => n.test(f.name) || t.test(f.type));
export async function leggiDocumento(file, occhi) {
  const [, , leggi] = TIPI.find(([n]) => n.test(file.name)) || TIPI.find(([, t]) => t.test(file.type));
  return leggi(file, occhi);
}

// ------------------------------------------------ PDF
const dataPdf = (s) => { const m = /D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s || ''); return m ? [`${m[1]}-${m[2] || '01'}-${m[3] || '01'}`, m[4] ? ` alle ${m[4]}:${m[5] || '00'}` : ''] : null; };
async function pdf(file, occhi) {
  const lib = await import('../../vendor/pdf/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf/pdf.worker.min.mjs', import.meta.url).href;
  const r = nuovo('PDF'), d = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false, verbosity: 0 }).promise.catch((e) => { throw new Error(e.name === 'PasswordException' ? 'Il PDF è protetto da una password.' : 'Il PDF non si apre: è rovinato.'); });
  const { info = {}, metadata } = await d.getMetadata().catch(() => ({}));
  F(r, 'Pagine', String(d.numPages)); F(r, 'Titolo interno', info.Title); F(r, 'Autore indicato', info.Author); F(r, 'Scritto con', info.Creator); F(r, 'Convertito con', info.Producer);
  const a = dataPdf(info.CreationDate), b = dataPdf(info.ModDate);
  if (a) { F(r, 'Creato il', data(a[0]) + a[1]); r.tempi.push([a[0], 'PDF creato']); } if (b && b.join() !== a?.join()) { F(r, 'Modificato il', data(b[0]) + b[1]); r.tempi.push([b[0], 'PDF modificato']); }
  if (a && b && b.join('') < a.join('')) r.note.push(['attenzione', 'La data di modifica è prima di quella di creazione: qualcuno ha toccato i dati del file, o l\'orologio era sbagliato.']);
  const storia = metadata?.get?.('xmpmm:documentid'); if (storia) F(r, 'Identificativo XMP', storia);
  const n = Math.min(d.numPages, 150), testi = [], link = new Set();
  for (let i = 1; i <= n; i++) {
    const p = await d.getPage(i), c = await p.getTextContent();
    let t = '', y = null; for (const s of c.items) { if (y != null && Math.abs(s.transform?.[5] - y) > 3) t += '\n'; t += s.str; if (s.hasEOL) t += '\n'; else if (!s.str.endsWith(' ')) t += ' '; y = s.transform?.[5] ?? y; }
    testi.push(t);
    for (const x of await p.getAnnotations().catch(() => [])) if (x.url) link.add(x.url);
    p.cleanup();
  }
  if (d.numPages > n) r.note.push(['info', `Ho letto le prime ${n} pagine su ${d.numPages}.`]);
  const immagine = async (i, lato) => { const p = await d.getPage(i), v = p.getViewport({ scale: 1 }), w = p.getViewport({ scale: lato / Math.max(v.width, v.height) }), c = document.createElement('canvas'); c.width = w.width; c.height = w.height; await p.render({ canvasContext: c.getContext('2d'), viewport: w, canvas: c }).promise; return c; };
  try { r.copertina = (await immagine(1, 700)).toDataURL('image/jpeg', 0.8); } catch { /* si va avanti senza */ }
  if (testi.join('').replace(/\s/g, '').length < 40 * Math.min(n, 3) && occhi) {  // pagine scansionate: si leggono come foto
    const quante = Math.min(n, 6);
    for (let i = 1; i <= quante; i++) try { testi[i - 1] = (await occhi(await createImageBitmap(await immagine(i, 1800)))).map((l) => l.testo).join('\n'); } catch { break; }
    r.note.push(['info', `Il PDF è una scansione: il testo è stato letto dalle immagini${n > quante ? `, solo dalle prime ${quante} pagine` : ''}.`]);
  }
  r.testo = testi.join('\n\n') + '\n' + [...link].join('\n');
  if (link.size) F(r, 'Collegamenti', [...link].slice(0, 60));
  d.loadingTask.destroy();
  return r;
}

// ------------------------------------------------ Word, Excel, PowerPoint, OpenDocument
const paragrafi = (t) => t.replace(/<(?:w:tab|w:br|text:tab|text:line-break)[^>]*\/>/g, ' ').replace(/<\/(?:w:p|a:p|text:p|text:h|si|row)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'').replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&amp;/g, '&');
async function ufficio(file) {
  const z = await apriZip(await file.arrayBuffer(), (n) => /\.(xml|rels)$|media\/|Pictures\//.test(n)), leggi = (n) => { const e = z.get(n); return e ? dec.decode(e.byte) : ''; }, r = nuovo({ docx: 'Word', docm: 'Word', xlsx: 'Excel', xlsm: 'Excel', pptx: 'PowerPoint' }[file.name.split('.').pop().toLowerCase()] || 'OpenDocument');
  const core = xml(leggi('docProps/core.xml') || leggi('meta.xml') || '<x/>'), app = xml(leggi('docProps/app.xml') || '<x/>');
  F(r, 'Titolo interno', nodo(core, 'title')); F(r, 'Autore indicato', nodo(core, 'creator') || nodo(core, 'initial-creator')); F(r, 'Ultima modifica di', nodo(core, 'lastModifiedBy')); F(r, 'Azienda indicata', nodo(app, 'Company')); F(r, 'Scritto con', nodo(app, 'Application') || nodo(core, 'generator'), nodo(app, 'AppVersion'));
  const a = nodo(core, 'created') || nodo(core, 'creation-date'), b = nodo(core, 'modified') || nodo(core, 'date'), tempo = +nodo(app, 'TotalTime');
  F(r, 'Creato il', quando(a)); F(r, 'Modificato il', quando(b)); F(r, 'Stampato il', quando(nodo(core, 'lastPrinted'))); F(r, 'Revisioni', nodo(core, 'revision') || nodo(core, 'editing-cycles')); F(r, 'Tempo di lavoro', tempo ? (tempo < 60 ? `${tempo} minuti` : `${Math.round(tempo / 60)} ore`) : ''); F(r, 'Modello usato', nodo(app, 'Template').replace(/^Normal\.dotm$/i, ''));
  if (a) r.tempi.push([dataIso(a), 'Documento creato']); if (b) r.tempi.push([dataIso(b), 'Documento modificato']);
  const pezzi = [...z.keys()].filter((n) => /^(word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)|xl\/sharedStrings|ppt\/slides\/slide\d+|ppt\/notesSlides\/notesSlide\d+|content)\.xml$/.test(n)).sort((m, n) => m.localeCompare(n, 'en', { numeric: true }));
  r.testo = pezzi.map((n) => paragrafi(leggi(n))).join('\n\n');
  const fogli = [...leggi('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]+)"([^>]*)/g)]; if (fogli.length) { F(r, 'Fogli', fogli.map((m) => m[1] + (/state="(very)?hidden/i.test(m[2]) ? ' (nascosto)' : ''))); if (fogli.some((m) => /hidden/i.test(m[2]))) r.note.push(['attenzione', 'Il file contiene fogli nascosti.']); }
  const autori = new Set([...leggi('word/comments.xml').matchAll(/w:author="([^"]+)"/g), ...leggi('word/document.xml').matchAll(/<w:(?:ins|del) [^>]*w:author="([^"]+)"/g)].map((m) => m[1])); if (autori.size) { F(r, 'Hanno commentato o corretto', [...autori]); r.note.push(['info', 'Restano commenti o revisioni di altre persone.']); }
  const fuori = new Set(); for (const n of z.keys()) if (n.endsWith('.rels')) for (const m of leggi(n).matchAll(/Target="([^"]+)"[^>]*TargetMode="External"/g)) fuori.add(m[1].replace(/&amp;/g, '&')); if (fuori.size) { F(r, 'Collegamenti', [...fuori].slice(0, 60)); r.testo += '\n' + [...fuori].join('\n'); }
  for (const [n, e] of z) if (/(media|Pictures)\/.+\.(jpe?g|png|heic|webp|tiff?)$/i.test(n) && e.byte.length > 12000 && r.immagini.length < 12) r.immagini.push(new File([e.byte], n.split('/').pop(), { type: /png$/i.test(n) ? 'image/png' : 'image/jpeg' }));
  return r;
}

// ------------------------------------------------ email
const parola = (s) => s.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=(\s+(?==\?))?/gi, (_, c, m, t) => { try { return new TextDecoder(c).decode(m.toLowerCase() === 'b' ? byte64(t) : byteQp(t.replace(/_/g, ' '))); } catch { return t; } });
const byte64 = (t) => Uint8Array.from(atob(t.replace(/[^A-Za-z0-9+/=]/g, '')), (c) => c.charCodeAt(0));
const byteQp = (t) => { const u = t.replace(/=\r?\n/g, ''), v = []; for (let i = 0; i < u.length; i++) if (u[i] === '=' && /^[0-9A-F]{2}$/i.test(u.slice(i + 1, i + 3))) { v.push(parseInt(u.slice(i + 1, i + 3), 16)); i += 2; } else v.push(u.charCodeAt(i) & 255); return new Uint8Array(v); };
function parte(t) {  // intestazioni e corpo, anche annidati
  const m = /\r?\n\r?\n/.exec(t), testa = (m ? t.slice(0, m.index) : t).replace(/\r?\n[ \t]+/g, ' '), corpo = m ? t.slice(m.index + m[0].length) : '', h = [];
  for (const l of testa.split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) h.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); }
  return { h, uno: (k) => h.find((x) => x[0] === k)?.[1] || '', corpo };
}
export function leggiEmail(t) {
  const r = nuovo('Email'), p = parte(t), testi = [], file = [];
  const scendi = (q, n = 0) => {
    const tipo = q.uno('content-type') || 'text/plain', confine = /boundary="?([^";]+)"?/i.exec(tipo)?.[1];
    if (confine && n < 8) { for (const s of q.corpo.split('--' + confine).slice(1)) if (!s.startsWith('--')) scendi(parte(s.replace(/^\r?\n/, '')), n + 1); return; }
    const c = q.uno('content-transfer-encoding').toLowerCase(), b = c === 'base64' ? byte64(q.corpo) : c === 'quoted-printable' ? byteQp(q.corpo) : Uint8Array.from(q.corpo, (x) => x.charCodeAt(0) & 255), nome = parola(/name="?([^";]+)"?/i.exec(q.uno('content-disposition') + ';' + tipo)?.[1] || '');
    if (nome || !/^text\//i.test(tipo)) { if (b.length) file.push(new File([b], nome || 'allegato', { type: tipo.split(';')[0].trim() })); } else { let s; try { s = new TextDecoder(/charset="?([\w-]+)/i.exec(tipo)?.[1] || 'utf-8').decode(b); } catch { s = dec.decode(b); } testi.push(/html/i.test(tipo) ? s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/href="([^"]+)"/gi, '> $1 <').replace(/<[^>]+>/g, ' ') : s); }
  };
  scendi(p);
  const da = parola(p.uno('from')), ritorno = parola(p.uno('return-path')), risposta = parola(p.uno('reply-to')), dom = (s) => /@([\w.-]+)/.exec(s)?.[1]?.toLowerCase() || '';
  F(r, 'Oggetto', parola(p.uno('subject'))); F(r, 'Da', da); F(r, 'A', parola(p.uno('to'))); F(r, 'Data', quando(p.uno('date')) || p.uno('date')); F(r, 'Rispondi a', risposta); F(r, 'Mittente tecnico', ritorno); F(r, 'Spedita con', p.uno('x-mailer') || p.uno('user-agent'));
  const g = dataIso(p.uno('date')); if (g) r.tempi.push([g, 'Email spedita']);
  if (dom(da) && dom(ritorno) && !dom(ritorno).endsWith(dom(da)) && !dom(da).endsWith(dom(ritorno))) r.note.push(['attenzione', `Il mittente mostrato è di ${dom(da)}, ma l'email torna indietro a ${dom(ritorno)}: succede con le newsletter, ma anche con le email false.`]);
  if (dom(risposta) && dom(da) && dom(risposta) !== dom(da)) r.note.push(['attenzione', `Le risposte non vanno a chi scrive (${dom(da)}) ma a ${dom(risposta)}.`]);
  const auth = p.h.filter(([k]) => k === 'authentication-results' || k === 'arc-authentication-results').map((x) => x[1]).join(' '), esiti = ['spf', 'dkim', 'dmarc'].map((k) => [k.toUpperCase(), new RegExp(`${k}=(\\w+)`, 'i').exec(auth)?.[1]]).filter((x) => x[1]);
  if (esiti.length) { F(r, 'Controlli del server', esiti.map((x) => `${x[0]}: ${{ pass: 'superato', fail: 'fallito', softfail: 'fallito in parte', none: 'assente', neutral: 'neutro' }[x[1].toLowerCase()] || x[1]}`)); if (esiti.some((x) => /fail/i.test(x[1]))) r.note.push(['attenzione', 'Un controllo di autenticità è fallito: il mittente può essere falso.']); }
  const passi = p.h.filter(([k]) => k === 'received').map((x) => x[1]).reverse();  // dal primo server all'ultimo
  for (const s of passi) { const ip = [...s.split(/\bby\b/)[0].matchAll(/\[?((?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]*:[0-9a-f:]+)\]?/gi)].map((m) => leggiIp(m[1])).find((v) => v && !ipPrivato(v)); if (ip && !r.ip.includes(ip)) r.ip.push(ip); }
  const x = leggiIp((p.uno('x-originating-ip') || '').replace(/[[\]]/g, '')); if (x && !ipPrivato(x)) { r.ip = [x, ...r.ip.filter((v) => v !== x)]; r.note.push(['attenzione', `C'è l'indirizzo di chi ha scritto: ${x}.`]); }
  if (passi.length) F(r, 'Passaggi', passi.map((s) => s.replace(/\s+/g, ' ').slice(0, 160)));
  r.testo = testi.join('\n\n'); r.inPiu = [...new Set([da, ritorno, risposta].map(dom).filter(Boolean))].map((d) => 'https://' + d).join('\n'); r.allegati = file; if (file.length) F(r, 'Allegati', file.map((f) => f.name));
  return r;
}
async function email(file) { const b = new Uint8Array(await file.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return leggiEmail(t); }

// ------------------------------------------------ tracciati e testo
async function tracciato(file) {
  const r = nuovo('Tracciato');
  let t;
  if (/\.kmz$/i.test(file.name)) { const z = await apriZip(await file.arrayBuffer(), (n) => /\.kml$/i.test(n)); t = dec.decode([...z.values()][0]?.byte); } else t = await file.text();
  if (/^\s*[{[]/.test(t)) {
    const g = JSON.parse(t), giro = (f) => { if (!f) return; if (f.features) return f.features.forEach(giro); const k = f.geometry || f, n = f.properties?.name || '', c = k.coordinates; if (k.type === 'Point') r.punti.push({ lat: c[1], lon: c[0], nome: n }); else if (k.type === 'LineString') r.tracce.push(c.map(([x, y]) => ({ lat: y, lon: x }))); else if (/^(MultiLineString|Polygon)$/.test(k.type)) c.forEach((l) => r.tracce.push(l.map(([x, y]) => ({ lat: y, lon: x })))); };
    giro(g);
  } else {
    const d = xml(t);
    for (const s of d.getElementsByTagNameNS('*', 'trkseg')) r.tracce.push([...s.getElementsByTagNameNS('*', 'trkpt')].map((p) => ({ lat: +p.getAttribute('lat'), lon: +p.getAttribute('lon'), t: nodo(p, 'time'), q: parseFloat(nodo(p, 'ele')) })));
    for (const w of d.getElementsByTagNameNS('*', 'wpt')) r.punti.push({ lat: +w.getAttribute('lat'), lon: +w.getAttribute('lon'), nome: nodo(w, 'name') });
    for (const m of d.getElementsByTagNameNS('*', 'Placemark')) { const c = nodo(m, 'coordinates').split(/\s+/).filter(Boolean).map((s) => { const [x, y] = s.split(',').map(Number); return { lat: y, lon: x }; }); if (c.length === 1) r.punti.push({ ...c[0], nome: nodo(m, 'name') }); else if (c.length) r.tracce.push(c); }
    F(r, 'Creato con', d.documentElement?.getAttribute('creator'));
  }
  const tutti = r.tracce.flat(), tempi = tutti.map((p) => p.t).filter(Boolean).sort(); let m = 0;
  for (const l of r.tracce) for (let i = 1; i < l.length; i++) m += Math.hypot((l[i].lat - l[i - 1].lat) * 111320, (l[i].lon - l[i - 1].lon) * 111320 * Math.cos(l[i].lat * Math.PI / 180));
  if (m) F(r, 'Lunghezza', `${(m / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 })} km`); F(r, 'Punti segnati', r.punti.length ? String(r.punti.length) : '');
  if (tempi.length) { F(r, 'Partenza', quando(tempi[0])); F(r, 'Arrivo', quando(tempi.at(-1))); r.tempi.push([tempi[0].slice(0, 10), 'Inizio del tracciato']); const min = (Date.parse(tempi.at(-1)) - Date.parse(tempi[0])) / 60000; if (min > 0) F(r, 'Durata', min < 90 ? `${Math.round(min)} minuti` : `${(min / 60).toLocaleString('it-IT', { maximumFractionDigits: 1 })} ore`, m ? `media ${Math.round(m / 1000 / (min / 60))} km/h` : ''); }
  if (!r.tracce.length && !r.punti.length) throw new Error('Nel file non ci sono punti.');
  return r;
}
async function testo(file) {
  const r = nuovo('Testo'), t = (await file.slice(0, 6e6).text());
  r.testo = /\.html?$/i.test(file.name) ? t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/(?:href|src)="([^"]+)"/gi, '> $1 <').replace(/<[^>]+>/g, ' ') : /\.rtf$/i.test(file.name) ? t.replace(/\\'[0-9a-f]{2}/gi, (m) => String.fromCharCode(parseInt(m.slice(2), 16))).replace(/\\[a-z]+-?\d* ?|[{}]/gi, '') : t;
  if (/\.(csv|tsv)$/i.test(file.name)) {
    const righe = t.split(/\r?\n/).filter(Boolean), sep = ['\t', ';', ','].sort((a, b) => righe[0].split(b).length - righe[0].split(a).length)[0], testa = righe[0].split(sep).map((c) => c.replace(/"/g, '').trim().toLowerCase()), a = testa.findIndex((c) => /^(lat|latitude|latitudine|y)$/.test(c)), b = testa.findIndex((c) => /^(lon|lng|long|longitude|longitudine|x)$/.test(c)), n = testa.findIndex((c) => /name|nome|title|luogo/.test(c));
    F(r, 'Righe', String(righe.length - 1)); F(r, 'Colonne', testa.slice(0, 40));
    if (a >= 0 && b >= 0) for (const l of righe.slice(1, 501)) { const c = l.split(sep).map((v) => v.replace(/"/g, '').trim()), p = coordinate(`${c[a]?.replace(',', '.')}, ${c[b]?.replace(',', '.')}`); if (p) r.punti.push({ lat: p[0], lon: p[1], nome: c[n] || '' }); }
  }
  return r;
}
